import { Injectable } from '@nestjs/common';
import { AuthService } from '@thallesp/nestjs-better-auth';
import type { Prisma } from '../../generated/prisma/client';
import { accountsIn, type Auth } from '../../infra/auth';
import { PrismaService } from '../../infra/prisma';
import {
  AccessRefusal,
  Language,
  NoticedRecovery,
  ShopAccess,
  ShopScope,
} from '../entities';
import type { IShopAccessRepository } from '../interfaces';

const SESSION_FIELDS = {
  secondFactor: true,
  shopComputer: {
    select: { id: true, name: true, shopId: true, removedAt: true },
  },
  user: {
    select: {
      memberships: {
        where: { active: true },
        select: {
          id: true,
          language: true,
          providerId: true,
          shopId: true,
          shop: {
            select: {
              name: true,
              timeZone: true,
              operatingMode: true,
              whatsappSince: true,
              deliverySettings: {
                select: { offersDelivery: true, offersPickup: true },
                orderBy: { version: 'desc' },
                take: 1,
              },
              pickups: {
                where: { endedAt: null },
                select: { id: true },
                take: 1,
              },
            },
          },
          roles: { select: { role: true } },
        },
      },
    },
  },
} satisfies Prisma.SessionSelect;

type SessionRow = Prisma.SessionGetPayload<{ select: typeof SESSION_FIELDS }>;

type MembershipRow = SessionRow['user']['memberships'][number];

const isOwner = ({ roles }: MembershipRow) =>
  roles.some(({ role }) => role === 'owner');

/** Works out where the session is, and so whose access counts. */
function findMembership({
  shopComputer,
  secondFactor,
  user: { memberships },
}: SessionRow): MembershipRow | undefined {
  if (shopComputer) {
    return shopComputer.removedAt
      ? undefined
      : memberships.find(({ shopId }) => shopId === shopComputer.shopId);
  }

  if (!secondFactor) {
    return undefined;
  }

  const owned = memberships.filter(isOwner);

  // Nobody can own two shops yet. Guessing which one they mean isn't safe.
  return owned.length === 1 ? owned[0] : undefined;
}

export async function findShopAccess(
  db: Prisma.TransactionClient,
  sessionId: string,
  userId: string,
): Promise<ShopAccess | null> {
  const session = await db.session.findFirst({
    where: { id: sessionId, userId },
    select: SESSION_FIELDS,
  });

  const membership = session && findMembership(session);

  if (!membership) {
    return null;
  }

  const { shopComputer, secondFactor } = session;

  return {
    providerId: membership.providerId,
    shopId: membership.shopId,
    shopName: membership.shop.name,
    timeZone: membership.shop.timeZone,
    operatingMode: membership.shop.operatingMode,
    whatsappSince: membership.shop.whatsappSince,
    offersDelivery:
      membership.shop.deliverySettings[0]?.offersDelivery ?? false,
    offersPickup: membership.shop.deliverySettings[0]?.offersPickup ?? false,
    hasOpenPickups: membership.shop.pickups.length > 0,
    membershipId: membership.id,
    roles: membership.roles.map(({ role }) => role),
    language: membership.language,
    computer: shopComputer && { id: shopComputer.id, name: shopComputer.name },
    secondFactor,
  };
}

@Injectable()
export class PrismaShopAccessRepository implements IShopAccessRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService<Auth>,
  ) {}

  find(sessionId: string, userId: string): Promise<ShopAccess | null> {
    return findShopAccess(this.prisma, sessionId, userId);
  }

  async explainRefusal(
    sessionId: string,
    userId: string,
  ): Promise<AccessRefusal> {
    const session = await this.prisma.session.findFirst({
      where: { id: sessionId, userId },
      select: SESSION_FIELDS,
    });

    if (!session?.user.memberships.length) {
      return 'not_a_member';
    }

    const needsSecondFactor =
      !session.shopComputer &&
      !session.secondFactor &&
      session.user.memberships.some(isOwner);

    return needsSecondFactor
      ? 'second_factor_required'
      : 'computer_not_registered';
  }

  async findRecoveries(
    { providerId, shopId }: ShopScope,
    startedAfter: Date,
  ): Promise<NoticedRecovery[]> {
    const recoveries = await this.prisma.recovery.findMany({
      where: {
        providerId,
        shopId,
        OR: [{ startedAt: { gt: startedAfter } }, { tickets: { some: {} } }],
      },
      orderBy: { startedAt: 'asc' },
      select: {
        recordsUntil: true,
        startedAt: true,
        tickets: { take: 1, select: { id: true } },
      },
    });

    return recoveries.map(({ tickets, ...recovery }) => ({
      ...recovery,
      hasUncheckedTickets: tickets.length > 0,
    }));
  }

  async setLanguage(
    { providerId, shopId, membershipId }: ShopAccess,
    language: Language,
  ): Promise<void> {
    await this.prisma.membership.update({
      where: {
        providerId_shopId_id: { providerId, shopId, id: membershipId },
      },
      data: { language },
      select: { id: true },
    });
  }

  async moveSessionEnd(sessionId: string, expiresAt: Date): Promise<void> {
    const accounts = await accountsIn(this.authService.instance, this.prisma);

    await accounts.moveSessionEnd(sessionId, expiresAt);
  }
}
