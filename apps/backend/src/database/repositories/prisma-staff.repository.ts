import { Injectable } from '@nestjs/common';
import { AuthService } from '@thallesp/nestjs-better-auth';
import type { Prisma, StaffChangeKind } from '../../generated/prisma/client';
import { accountsIn, type Auth } from '../../infra/auth';
import { PrismaService } from '../../infra/prisma';
import { ShopScope, StaffMember, StaffRole } from '../entities';
import type {
  AddStaffMemberData,
  CreatePasswordLinkData,
  CreateShopData,
  IStaffRepository,
  IStaffTransaction,
  ResetSecondFactorData,
  SaveStaffAccessData,
  StaffAction,
  StaffChangeAuthor,
} from '../interfaces';
import { PrismaShopTransaction } from './prisma-shop-transaction';

const MEMBER_FIELDS = {
  id: true,
  active: true,
  revision: true,
  // PostgreSQL sorts an enum in the order it was declared in.
  roles: { select: { role: true }, orderBy: { role: 'asc' } },
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      twoFactorEnabled: true,
      // Only whether there is one. The hash itself isn't read.
      accounts: { where: { password: { not: null } }, select: { id: true } },
    },
  },
} satisfies Prisma.MembershipSelect;

type MemberRow = Prisma.MembershipGetPayload<{ select: typeof MEMBER_FIELDS }>;

const toStaffMember = ({
  id,
  active,
  revision,
  roles,
  user,
}: MemberRow): StaffMember => ({
  membershipId: id,
  userId: user.id,
  name: user.name,
  email: user.email,
  roles: roles.map(({ role }) => role),
  active,
  revision,
  hasPassword: user.accounts.length > 0,
  secondFactor: user.twoFactorEnabled ?? false,
});

type StaffChangeData = {
  kind: StaffChangeKind;
  roles: StaffRole[];
  active: boolean;
  author: StaffChangeAuthor;
  action: StaffAction;
};

class PrismaStaffTransaction
  extends PrismaShopTransaction
  implements IStaffTransaction
{
  constructor(
    tx: Prisma.TransactionClient,
    private readonly accounts: Awaited<ReturnType<typeof accountsIn>>,
  ) {
    super(tx);
  }

  async findStaffMember(
    { providerId, shopId }: ShopScope,
    membershipId: string,
  ): Promise<StaffMember | null> {
    const row = await this.tx.membership.findFirst({
      where: { providerId, shopId, id: membershipId },
      select: MEMBER_FIELDS,
    });

    return row && toStaffMember(row);
  }

  async findStaffAction(
    { providerId, shopId }: ShopScope,
    actionId: string,
  ): Promise<{ fingerprint: string; membershipId: string } | null> {
    const change = await this.tx.staffChange.findFirst({
      where: { providerId, shopId, actionId },
      select: { fingerprint: true, membershipId: true },
    });

    // A change with an action always has a fingerprint too.
    return change && { ...change, fingerprint: change.fingerprint ?? '' };
  }

  async isEmailInUse(email: string): Promise<boolean> {
    // Two shops don't share a lock, so without this both could find it free.
    await this.tx.$executeRaw`
      SELECT pg_advisory_xact_lock(hashtextextended(${email}, 0))
    `;

    return this.accounts.isEmailInUse(email);
  }

  async addStaffMember(
    scope: ShopScope,
    { name, email, roles, author, action }: AddStaffMemberData,
  ): Promise<StaffMember> {
    const { providerId, shopId } = scope;
    const userId = await this.accounts.create({ name, email });

    const { id: membershipId } = await this.tx.membership.create({
      data: { providerId, shopId, userId },
      select: { id: true },
    });

    await this.saveRoles(scope, membershipId, roles);

    return this.saveChange(scope, membershipId, {
      kind: 'added',
      roles,
      active: true,
      author,
      action,
    });
  }

  async saveStaffAccess(
    scope: ShopScope,
    { membershipId, userId, ...before }: StaffMember,
    { roles, active, author, action }: SaveStaffAccessData,
  ): Promise<StaffMember> {
    const wasOwner = before.active && before.roles.includes('owner');
    const becomesOwner = active && roles.includes('owner') && !wasOwner;

    await this.tx.membership.update({
      where: { id: membershipId },
      data: { active, revision: { increment: 1 } },
      select: { id: true },
    });

    await this.tx.membershipRole.deleteMany({ where: { membershipId } });
    await this.saveRoles(scope, membershipId, roles);

    if (!active) {
      // Links first, like Better Auth when a link is used. In the other order,
      // both at the same moment would wait for each other.
      await this.accounts.endPasswordLinks(userId);
      await this.accounts.endSessions(userId);
    } else if (becomesOwner) {
      // Made for an employee, which takes less than one for an owner.
      await this.accounts.endPasswordLinks(userId);
    }

    return this.saveChange(scope, membershipId, {
      kind: 'access',
      roles,
      active,
      author,
      action,
    });
  }

  async createPasswordLink(
    scope: ShopScope,
    { membershipId, userId, roles, active }: StaffMember,
    { author, expiresAt }: CreatePasswordLinkData,
  ): Promise<string> {
    const token = await this.accounts.createPasswordLink(userId, expiresAt);

    await this.saveChange(scope, membershipId, {
      kind: 'password_link',
      roles,
      active,
      author,
      action: null,
    });

    return token;
  }

  async resetSecondFactor(
    scope: ShopScope,
    { membershipId, userId, roles, active }: StaffMember,
    { author, action }: ResetSecondFactorData,
  ): Promise<StaffMember> {
    if (!author) {
      // Links first, as above. The operator's command makes a new one.
      await this.accounts.endPasswordLinks(userId);
    }

    await this.accounts.endSecondFactor(userId);

    if (author) {
      await this.accounts.endOtherSessions(userId, author.sessionId);
    } else {
      await this.accounts.endSessions(userId);
    }

    return this.saveChange(scope, membershipId, {
      kind: 'second_factor_reset',
      roles,
      active,
      author,
      action,
    });
  }

  async createShop({
    providerName,
    ...shop
  }: CreateShopData): Promise<ShopScope> {
    const { id: providerId } = await this.tx.provider.create({
      data: { name: providerName },
      select: { id: true },
    });

    const { id: shopId } = await this.tx.shop.create({
      data: { providerId, ...shop },
      select: { id: true },
    });

    return { providerId, shopId };
  }

  private async saveRoles(
    { providerId, shopId }: ShopScope,
    membershipId: string,
    roles: StaffRole[],
  ): Promise<void> {
    await this.tx.membershipRole.createMany({
      data: roles.map((role) => ({ providerId, shopId, membershipId, role })),
    });
  }

  /** Adds the history and returns the person as they are now. */
  private async saveChange(
    { providerId, shopId }: ShopScope,
    membershipId: string,
    { author, action, ...change }: StaffChangeData,
  ): Promise<StaffMember> {
    const { membership } = await this.tx.staffChange.create({
      data: {
        providerId,
        shopId,
        membershipId,
        authorId: author?.membershipId,
        sessionId: author?.sessionId,
        ...action,
        ...change,
      },
      select: { membership: { select: MEMBER_FIELDS } },
    });

    return toStaffMember(membership);
  }
}

@Injectable()
export class PrismaStaffRepository implements IStaffRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService<Auth>,
  ) {}

  async findStaff({ providerId, shopId }: ShopScope): Promise<StaffMember[]> {
    const rows = await this.prisma.membership.findMany({
      where: { providerId, shopId },
      orderBy: { id: 'asc' },
      select: MEMBER_FIELDS,
    });

    // The database may put every capital before the first small letter.
    return rows
      .map(toStaffMember)
      .sort((one, other) => one.name.localeCompare(other.name, 'en'));
  }

  async findByEmail(email: string) {
    const row = await this.prisma.membership.findFirst({
      where: { user: { email } },
      select: { id: true, providerId: true, shopId: true },
    });

    return (
      row && {
        providerId: row.providerId,
        shopId: row.shopId,
        membershipId: row.id,
      }
    );
  }

  async findShop(shopId: string): Promise<ShopScope | null> {
    const shop = await this.prisma.shop.findUnique({
      where: { id: shopId },
      select: { providerId: true },
    });

    return shop && { providerId: shop.providerId, shopId };
  }

  runStaffChange<T>(
    work: (change: IStaffTransaction) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(async (tx) =>
      work(
        new PrismaStaffTransaction(
          tx,
          await accountsIn(this.authService.instance, tx),
        ),
      ),
    );
  }
}
