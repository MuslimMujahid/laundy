import { Inject, Injectable } from '@nestjs/common';
import type { ShopScope, ShopSettings } from '../../../database/entities';
import {
  STAFF_REPOSITORY,
  type IStaffRepository,
  type IStaffTransaction,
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

export type AddOwnerInput = {
  shopId: string;
  owner: { name: string; email: string };
};

type OwnerLinkOptions = {
  resetSecondFactor: boolean;
  /** For someone at the shop who isn't an active owner in the records. */
  makeOwner?: boolean;
};

/** For the operator's commands only. No endpoint may reach this. */
@Injectable()
export class SetUpShopService {
  constructor(
    @Inject(STAFF_REPOSITORY)
    private readonly staffRepository: IStaffRepository,
  ) {}

  /** Creates a provider and shop, and returns a link for its first owner. */
  create({ providerName, shop, owner }: SetUpShopInput): Promise<PasswordLink> {
    return this.staffRepository.runStaffChange(async (change) => {
      await requireFreeEmail(change, owner.email);

      const scope = await change.createShop({ providerName, ...shop });

      return addFirstLink(change, scope, owner);
    });
  }

  /**
   * An owner whom the shop's records don't know, because they are from before
   * that person came. Returns a link for them.
   */
  async addOwner({ shopId, owner }: AddOwnerInput): Promise<PasswordLink> {
    const scope = await this.staffRepository.findShop(shopId);

    if (!scope) {
      throw badRequest('No shop has this ID');
    }

    return this.staffRepository.runStaffChange(async (change) => {
      await change.lockShop(scope);
      await requireFreeEmail(change, owner.email);

      return addFirstLink(change, scope, owner);
    });
  }

  /**
   * The way back for an owner whom no other owner can help. Two-step sign-in
   * stays on unless their phone and recovery codes are lost too.
   */
  async createOwnerLink(
    email: string,
    { resetSecondFactor, makeOwner = false }: OwnerLinkOptions,
  ): Promise<PasswordLink & { needsSecondFactor: boolean }> {
    const found = await this.staffRepository.findByEmail(email);

    if (!found) {
      throw badRequest('Nobody signs in with this email address');
    }

    return this.staffRepository.runStaffChange(async (change) => {
      await change.lockShop(found);

      let member = await findMember(change, found, found.membershipId);

      if (!member.active || !member.roles.includes('owner')) {
        if (!makeOwner) {
          throw badRequest(
            'This only works for an active owner. An owner makes the link for anyone else',
          );
        }

        member = await change.saveStaffAccess(found, member, {
          roles: [...new Set([...member.roles, 'owner' as const])],
          active: true,
          author: null,
          action: null,
        });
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

async function requireFreeEmail(
  change: IStaffTransaction,
  email: string,
): Promise<void> {
  if (await change.isEmailInUse(email)) {
    throw conflict(
      ErrorCodes.EMAIL_TAKEN,
      'Someone already signs in with this email address',
    );
  }
}

async function addFirstLink(
  change: IStaffTransaction,
  scope: ShopScope,
  { name, email }: SetUpShopInput['owner'],
): Promise<PasswordLink> {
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
}
