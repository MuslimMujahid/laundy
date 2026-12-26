import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { ShopDetails, ShopTexts } from '../../../database/entities';
import {
  SHOP_DETAILS_REPOSITORY,
  type IShopDetailsRepository,
} from '../../../database/interfaces';
import { fingerprintOf, requireSameFingerprint } from '../../../shared/actions';
import { ApiException, badRequest, ErrorCodes } from '../../../shared/errors';
import { AuthorizeShopService } from '../../shop-session/services';

export type SetShopDetailsInput = {
  /** Who the page was opened by. */
  membershipId: string;
  actionId: string;
  expectedVersion: number;
  address?: string;
  phone?: string;
  terms?: string;
};

@Injectable()
export class SetShopDetailsService {
  constructor(
    @Inject(SHOP_DETAILS_REPOSITORY)
    private readonly detailsRepository: IShopDetailsRepository,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /** Saves new texts once per action ID, and returns the current ones. */
  set(session: UserSession, input: SetShopDetailsInput): Promise<ShopDetails> {
    const { membershipId, actionId, expectedVersion } = input;

    const texts: ShopTexts = {
      address: input.address ?? null,
      phone: input.phone ?? null,
      terms: input.terms ?? null,
    };

    const fingerprint = fingerprintOf([
      expectedVersion,
      texts.address,
      texts.phone,
      texts.terms,
    ]);

    return this.detailsRepository.runDetailsChange(async (change) => {
      const access = await this.authorizeShop.lockShop(
        change,
        session,
        (found) => this.authorizeShop.requireOwnerAs(membershipId, found),
      );

      const current = await change.findCurrentDetails(access);
      const existing = await change.findDetailsAction(access, actionId);

      if (existing && current) {
        requireSameFingerprint(existing, fingerprint);

        return current;
      }

      if ((current?.version ?? 0) !== expectedVersion) {
        throw new ApiException({
          code: ErrorCodes.DETAILS_CHANGED,
          message: 'The texts have changed since this page showed them',
          status: HttpStatus.CONFLICT,
        });
      }

      const isUnchanged =
        texts.address === (current?.address ?? null) &&
        texts.phone === (current?.phone ?? null) &&
        texts.terms === (current?.terms ?? null);

      if (isUnchanged) {
        throw badRequest('Nothing has changed');
      }

      await change.createDetails(access, {
        ...texts,
        version: expectedVersion + 1,
        membershipId: access.membershipId,
        sessionId: session.session.id,
        actionId,
        fingerprint,
      });

      const saved = await change.findCurrentDetails(access);

      if (!saved) {
        throw new Error('The new texts could not be read back');
      }

      return saved;
    });
  }
}
