import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type {
  AccessRefusal,
  NoticedRecovery,
  ShopAccess,
  StaffRole,
} from '../../../database/entities';
import {
  SHOP_ACCESS_REPOSITORY,
  type IShopAccessRepository,
  type IShopTransaction,
} from '../../../database/interfaces';
import {
  ApiException,
  ErrorCodes,
  type ErrorCode,
} from '../../../shared/errors';

/** Two weeks, in which customers come for most of what was taken in. */
const RECOVERY_NOTICE_MS = 14 * 24 * 60 * 60_000;

const REFUSALS: Record<AccessRefusal, { code: ErrorCode; message: string }> = {
  not_a_member: {
    code: ErrorCodes.NOT_A_MEMBER,
    message: "This person doesn't work at a shop",
  },
  computer_not_registered: {
    code: ErrorCodes.COMPUTER_NOT_REGISTERED,
    message: 'This is only possible after signing in on a computer of the shop',
  },
  second_factor_required: {
    code: ErrorCodes.SECOND_FACTOR_REQUIRED,
    message: 'Outside the shop, an owner needs two-step sign-in',
  },
};

function forbidden(
  message: string,
  code: ErrorCode = ErrorCodes.FORBIDDEN,
): ApiException {
  return new ApiException({
    code,
    message,
    status: HttpStatus.FORBIDDEN,
  });
}

@Injectable()
export class AuthorizeShopService {
  constructor(
    @Inject(SHOP_ACCESS_REPOSITORY)
    private readonly shopAccessRepository: IShopAccessRepository,
  ) {}

  /** The same as `member`, but says why there is no access. */
  async open(session: UserSession): Promise<ShopAccess> {
    const { id } = session.session;
    const access = await this.shopAccessRepository.find(id, session.user.id);

    if (!access) {
      const { code, message } =
        REFUSALS[
          await this.shopAccessRepository.explainRefusal(id, session.user.id)
        ];

      throw forbidden(message, code);
    }

    return access;
  }

  /**
   * Which periods are missing, the oldest first. Tickets from such a period
   * aren't in any list, so this stays for a while after the last check.
   */
  findRecoveries(access: ShopAccess): Promise<NoticedRecovery[]> {
    return this.shopAccessRepository.findRecoveries(
      access,
      new Date(Date.now() - RECOVERY_NOTICE_MS),
    );
  }

  /** The session's shop, whatever its role, at the shop or elsewhere. */
  async member(session: UserSession): Promise<ShopAccess> {
    return this.requireMember(
      await this.shopAccessRepository.find(session.session.id, session.user.id),
    );
  }

  /** The session's shop, if it is at the shop with one of these roles. */
  async atShop(session: UserSession, roles: StaffRole[]): Promise<ShopAccess> {
    return this.requireAtShop(await this.member(session), roles);
  }

  /** The same check for access that was read inside a transaction. */
  requireAtShop(access: ShopAccess | null, roles: StaffRole[]): ShopAccess {
    const member = this.requireMember(access);

    if (!member.computer) {
      throw forbidden('This is only possible from a session at the shop');
    }

    return this.requireRole(member, roles);
  }

  /** The same check for a change sent from a page. */
  requireAtShopAs(
    membershipId: string,
    access: ShopAccess | null,
    roles: StaffRole[],
  ): ShopAccess {
    return this.requireAtShop(
      this.requireMemberAs(membershipId, access),
      roles,
    );
  }

  /** The session's shop, if it belongs to an owner, at the shop or elsewhere. */
  async owner(session: UserSession): Promise<ShopAccess> {
    return this.requireRole(await this.member(session), ['owner']);
  }

  /** The same check for a change sent from a page. */
  requireOwnerAs(membershipId: string, access: ShopAccess | null): ShopAccess {
    return this.requireRole(this.requireMemberAs(membershipId, access), [
      'owner',
    ]);
  }

  /**
   * For what could give someone the access of an owner elsewhere. A password
   * that a colleague saw at the counter isn't enough for that.
   */
  requireSecondFactor({ secondFactor }: ShopAccess): void {
    if (!secondFactor) {
      throw forbidden(
        'This takes two-step sign-in. Sign in with a code first',
        ErrorCodes.SECOND_FACTOR_REQUIRED,
      );
    }
  }

  /**
   * Locks the shop for a change, and returns the session's access. An owner may
   * have ended it while the change waited, so it is read again afterwards.
   */
  async lockShop(
    transaction: IShopTransaction,
    { session, user }: UserSession,
    requireAccess: (access: ShopAccess | null) => ShopAccess,
  ): Promise<ShopAccess> {
    const readAccess = async () =>
      requireAccess(await transaction.findAccess(session.id, user.id));

    await transaction.lockShop(await readAccess());

    return readAccess();
  }

  /**
   * Payments and pickups need a single authority. In a web-only shop that is
   * the server. In any other shop it is the designated phone.
   */
  requireServerApproval({ operatingMode }: ShopAccess): void {
    if (operatingMode !== 'web') {
      throw forbidden('This shop approves this on its designated phone');
    }
  }

  /**
   * Tabs share one session, so a page can still be open after a colleague
   * signed in elsewhere in the browser. Its changes must not be recorded in the
   * colleague's name.
   */
  requireMemberAs(membershipId: string, access: ShopAccess | null): ShopAccess {
    const member = this.requireMember(access);

    if (member.membershipId !== membershipId.toLowerCase()) {
      throw new ApiException({
        code: ErrorCodes.SESSION_CHANGED,
        message: 'Someone else has signed in since this page was opened',
        status: HttpStatus.CONFLICT,
      });
    }

    return member;
  }

  private requireRole(member: ShopAccess, roles: StaffRole[]): ShopAccess {
    if (!member.roles.some((role) => roles.includes(role))) {
      throw forbidden(`This needs one of these roles: ${roles.join(', ')}`);
    }

    return member;
  }

  private requireMember(access: ShopAccess | null): ShopAccess {
    if (!access) {
      throw forbidden('This session has no access to a shop');
    }

    return access;
  }
}
