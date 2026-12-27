import { Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import {
  PROMO_REPOSITORY,
  type IPromoRepository,
} from '../../../database/interfaces';
import { fingerprintOf, requireSameFingerprint } from '../../../shared/actions';
import { dayAt } from '../../../shared/calendar';
import { badRequest } from '../../../shared/errors';
import { AuthorizeShopService } from '../../shop-session/services';
import { withState } from './describe-promo';

export type CreatePromoInput = {
  /** Who the page was opened by. */
  membershipId: string;
  actionId: string;
  name: string;
  percent?: number;
  amountIdr?: number;
  minimumIdr?: number;
  serviceIds: string[];
  firstDay?: string;
  lastDay?: string;
};

/** Staff have to find the right one while a customer waits. */
const MOST_OPEN = 50;

@Injectable()
export class CreatePromoService {
  constructor(
    @Inject(PROMO_REPOSITORY)
    private readonly promoRepository: IPromoRepository,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /** Creates a promo once per action ID. Its terms never change after that. */
  create(session: UserSession, input: CreatePromoInput) {
    const { membershipId, actionId } = input;

    const terms = {
      name: input.name,
      percent: input.percent ?? null,
      amountIdr: input.amountIdr ?? null,
      minimumIdr: input.minimumIdr ?? null,
      firstDay: input.firstDay ?? null,
      lastDay: input.lastDay ?? null,
      serviceIds: input.serviceIds.map((id) => id.toLowerCase()).sort(),
    };

    const { firstDay, lastDay, serviceIds } = terms;

    if ((terms.percent === null) === (terms.amountIdr === null)) {
      throw badRequest('A promo takes off either a percentage or an amount');
    }

    const fingerprint = fingerprintOf([
      'promo.create',
      terms.name,
      terms.percent,
      terms.amountIdr,
      terms.minimumIdr,
      firstDay,
      lastDay,
      serviceIds,
    ]);

    return this.promoRepository.runChange(async (change) => {
      const access = await this.authorizeShop.lockShop(
        change,
        session,
        (found) => this.authorizeShop.requireOwnerAs(membershipId, found),
      );

      const today = dayAt(new Date(), access.timeZone);
      const existing = await change.findAction(access, actionId);

      if (existing) {
        requireSameFingerprint(existing, fingerprint);

        const promo = await change.find(access, existing.id);

        if (!promo) {
          throw new Error('The promo of this action could not be read');
        }

        return withState(promo, today);
      }

      if (firstDay && lastDay && lastDay < firstDay) {
        throw badRequest('The last day is before the first day');
      }

      if (lastDay && lastDay < today) {
        throw badRequest('The last day has already passed');
      }

      const open = await change.findOpen(access, today);

      if (open.length >= MOST_OPEN) {
        throw badRequest(
          `A shop can have ${MOST_OPEN} promos at a time. End one first`,
        );
      }

      const isNameTaken = open.some(
        ({ name }) => name.toLowerCase() === terms.name.toLowerCase(),
      );

      if (isNameTaken) {
        throw badRequest('Another promo already has this name');
      }

      const offered = await change.findOfferedServices(access, serviceIds);

      if (offered.length !== serviceIds.length) {
        throw badRequest('A promo is only for services that the shop offers');
      }

      const promo = await change.create(access, {
        ...terms,
        author: {
          membershipId: access.membershipId,
          sessionId: session.session.id,
        },
        actionId,
        fingerprint,
      });

      return withState(promo, today);
    });
  }
}
