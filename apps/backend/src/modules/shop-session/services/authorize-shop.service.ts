import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { ShopAccess, StaffRole } from '../../../database/entities';
import {
  SHOP_ACCESS_REPOSITORY,
  type IShopAccessRepository,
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

    if (!member.roles.some((role) => roles.includes(role))) {
      throw forbidden(`This needs one of these roles: ${roles.join(', ')}`);
    }

    return member;
  }

  /**
   * The same check for a change sent from a page. Tabs share one session, so a
   * page can still be open after a colleague signed in elsewhere in the browser.
   * Its changes must not be recorded in the colleague's name.
   */
  requireAtShopAs(
    membershipId: string,
    access: ShopAccess | null,
    roles: StaffRole[],
  ): ShopAccess {
    const member = this.requireMember(access);

    if (member.membershipId !== membershipId.toLowerCase()) {
      throw new ApiException({
        code: ErrorCodes.SESSION_CHANGED,
        message: 'Someone else has signed in since this page was opened',
        status: HttpStatus.CONFLICT,
      });
    }

    return this.requireAtShop(member, roles);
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

  private requireMember(access: ShopAccess | null): ShopAccess {
    if (!access) {
      throw forbidden('This session has no access to a shop');
    }

    return access;
  }
}
