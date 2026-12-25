import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { ShopAccess, StaffRole } from '../../../database/entities';
import {
  SHOP_ACCESS_REPOSITORY,
  type IShopAccessRepository,
  type IShopTransaction,
} from '../../../database/interfaces';
import { ApiException, ErrorCodes } from '../../../shared/errors';

function forbidden(message: string): ApiException {
  return new ApiException({
    code: ErrorCodes.FORBIDDEN,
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

  /** The session's shop, whatever its role or context. */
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

    if (member.context !== 'shop') {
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
    return this.requireAtShop(this.requireSame(membershipId, access), roles);
  }

  /** The session's shop, if it belongs to an owner, at the shop or elsewhere. */
  async owner(session: UserSession): Promise<ShopAccess> {
    return this.requireRole(await this.member(session), ['owner']);
  }

  /** The same check for a change sent from a page. */
  requireOwnerAs(membershipId: string, access: ShopAccess | null): ShopAccess {
    return this.requireRole(this.requireSame(membershipId, access), ['owner']);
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
  private requireSame(
    membershipId: string,
    access: ShopAccess | null,
  ): ShopAccess {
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
