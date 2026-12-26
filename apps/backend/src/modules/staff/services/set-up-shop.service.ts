import { Inject, Injectable } from '@nestjs/common';
import type { ShopSettings } from '../../../database/entities';
import {
  STAFF_REPOSITORY,
  type IStaffRepository,
} from '../../../database/interfaces';
import { badRequest, conflict, ErrorCodes } from '../../../shared/errors';
import type { PasswordLink } from './create-password-link.service';
import { findMember } from './find-member';
import { passwordLinkExpiry } from './password-link-expiry';

export type SetUpShopInput = {
  providerName: string;
  shop: ShopSettings;
  owner: { name: string; email: string };
};

/** For the operator's commands only. No endpoint may reach this. */
@Injectable()
export class SetUpShopService {
  constructor(
    @Inject(STAFF_REPOSITORY)
    private readonly staffRepository: IStaffRepository,
  ) {}

  /** Creates a provider and shop, and returns a link for its first owner. */
  create({
    providerName,
    shop,
    owner: { name, email },
  }: SetUpShopInput): Promise<PasswordLink> {
    return this.staffRepository.runStaffChange(async (change) => {
      if (await change.isEmailInUse(email)) {
        throw conflict(
          ErrorCodes.EMAIL_TAKEN,
          'Someone already signs in with this email address',
        );
      }

      const scope = await change.createShop({ providerName, ...shop });

      const owner = await change.addStaffMember(scope, {
        name,
        email,
        roles: ['owner'],
        author: null,
        action: null,
      });

      const expiresAt = passwordLinkExpiry();

      const token = await change.createPasswordLink(scope, owner, {
        author: null,
        expiresAt,
      });

      return { token, expiresAt };
    });
  }

  /**
   * The way back for an owner whom no other owner can help. Two-step sign-in
   * stays on unless their phone and recovery codes are lost too.
   */
  async createOwnerLink(
    email: string,
    { resetSecondFactor }: { resetSecondFactor: boolean },
  ): Promise<PasswordLink & { needsSecondFactor: boolean }> {
    const found = await this.staffRepository.findByEmail(email);

    if (!found) {
      throw badRequest('Nobody signs in with this email address');
    }

    return this.staffRepository.runStaffChange(async (change) => {
      await change.lockShop(found);

      const member = await findMember(change, found, found.membershipId);

      if (!member.active || !member.roles.includes('owner')) {
        throw badRequest(
          'This only works for an active owner. An owner makes the link for anyone else',
        );
      }

      if (resetSecondFactor && member.secondFactor) {
        await change.resetSecondFactor(found, member, {
          author: null,
          action: null,
        });
      }

      const expiresAt = passwordLinkExpiry();

      const token = await change.createPasswordLink(found, member, {
        author: null,
        expiresAt,
      });

      return {
        token,
        expiresAt,
        needsSecondFactor: member.secondFactor && !resetSecondFactor,
      };
    });
  }
}
