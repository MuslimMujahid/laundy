import { Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import {
  PROMO_REPOSITORY,
  type IPromoRepository,
} from '../../../database/interfaces';
import { dayAt } from '../../../shared/calendar';
import { notFound } from '../../../shared/errors';
import { AuthorizeShopService } from '../../shop-session/services';
import { withState } from './describe-promo';

@Injectable()
export class EndPromoService {
  constructor(
    @Inject(PROMO_REPOSITORY)
    private readonly promoRepository: IPromoRepository,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /**
   * Nobody can give it from now on. Orders that have it keep their discount.
   * Repeats do nothing.
   */
  end(
    session: UserSession,
    { membershipId, promoId }: { membershipId: string; promoId: string },
  ) {
    return this.promoRepository.runChange(async (change) => {
      const access = await this.authorizeShop.lockShop(
        change,
        session,
        (found) => this.authorizeShop.requireOwnerAs(membershipId, found),
      );

      const promo = await change.find(access, promoId);

      if (!promo) {
        throw notFound('No promo of this shop has this ID');
      }

      const ended = promo.endedAt
        ? promo
        : await change.end(promoId, {
            membershipId: access.membershipId,
            sessionId: session.session.id,
          });

      return withState(ended, dayAt(new Date(), access.timeZone));
    });
  }
}
