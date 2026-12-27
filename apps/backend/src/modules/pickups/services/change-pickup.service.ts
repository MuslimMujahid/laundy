import { Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type {
  Pickup,
  PickupTerms,
  ShopAccess,
} from '../../../database/entities';
import {
  PICKUP_REPOSITORY,
  type IPickupRepository,
  type IPickupTransaction,
  type PickupActionData,
} from '../../../database/interfaces';
import { fingerprintOf, requireSameFingerprint } from '../../../shared/actions';
import {
  ErrorCodes,
  badRequest,
  conflict,
  notFound,
} from '../../../shared/errors';
import { requireOpenPickup } from '../../../shared/pickups';
import { AuthorizeShopService } from '../../shop-session/services';

type PickupAction = {
  /** Who the page was opened by. */
  membershipId: string;
  actionId: string;
};

export type RequestPickupInput = PickupAction &
  Omit<PickupTerms, 'note'> & { note?: string };

/** What staff saw is part of it, so nothing is based on an older page. */
type OpenPickupAction = PickupAction & {
  pickupId: string;
  expectedRevision: number;
};

export type ChangePickupInput = RequestPickupInput & OpenPickupAction;
export type ReceivePickupInput = OpenPickupAction;
export type CancelPickupInput = OpenPickupAction & { reason: string };

type Change = {
  access: ShopAccess;
  transaction: IPickupTransaction;
  action: PickupActionData;
};

const toTerms = ({
  customerName,
  customerPhone,
  address,
  note,
  pickupAt,
}: RequestPickupInput): PickupTerms => ({
  customerName,
  customerPhone,
  address,
  note: note ?? null,
  pickupAt,
});

const contentOf = (terms: PickupTerms) => [
  terms.customerName,
  terms.customerPhone,
  terms.address,
  terms.note,
  terms.pickupAt.toISOString(),
];

@Injectable()
export class ChangePickupService {
  constructor(
    @Inject(PICKUP_REPOSITORY)
    private readonly pickupRepository: IPickupRepository,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  request(session: UserSession, input: RequestPickupInput): Promise<Pickup> {
    const terms = toTerms(input);

    return this.runOnce(
      session,
      input,
      ['pickup.request', ...contentOf(terms)],
      async ({ access, transaction, action }) => {
        const settings = await transaction.findDeliverySettings(access);

        if (!settings?.offersPickup) {
          throw conflict(
            ErrorCodes.DELIVERY_CHANGED,
            "The shop doesn't offer home pickup now",
          );
        }

        requireLater(terms.pickupAt, action.at);

        return transaction.createPickup(access, { terms, action });
      },
    );
  }

  change(session: UserSession, input: ChangePickupInput): Promise<Pickup> {
    const terms = toTerms(input);

    return this.changeOpen(
      session,
      input,
      ['pickup.change', ...contentOf(terms)],
      (pickup, { access, transaction, action }) => {
        // One that has passed can stay while something else changes.
        if (terms.pickupAt.getTime() !== pickup.pickupAt.getTime()) {
          requireLater(terms.pickupAt, action.at);
        }

        return transaction.savePickupChange(access, {
          pickupId: pickup.id,
          kind: 'changed',
          revision: pickup.revision + 1,
          terms,
          reason: null,
          action,
        });
      },
    );
  }

  /** The bag is in the shop, but nobody has weighed it. */
  receive(session: UserSession, input: ReceivePickupInput): Promise<Pickup> {
    return this.changeOpen(
      session,
      input,
      ['pickup.receive'],
      (pickup, { access, transaction, action }) => {
        if (pickup.state !== 'requested') {
          throw conflict(
            ErrorCodes.PICKUP_CHANGED,
            'This bag is at the shop already',
          );
        }

        return transaction.savePickupChange(access, {
          pickupId: pickup.id,
          kind: 'arrived',
          revision: pickup.revision + 1,
          terms: null,
          reason: null,
          action,
        });
      },
    );
  }

  cancel(session: UserSession, input: CancelPickupInput): Promise<Pickup> {
    return this.changeOpen(
      session,
      input,
      ['pickup.cancel', input.reason],
      (pickup, { access, transaction, action }) =>
        transaction.savePickupChange(access, {
          pickupId: pickup.id,
          kind: 'cancelled',
          revision: pickup.revision + 1,
          terms: null,
          reason: input.reason,
          action,
        }),
    );
  }

  private changeOpen(
    session: UserSession,
    input: OpenPickupAction,
    content: unknown[],
    work: (pickup: Pickup, change: Change) => Promise<Pickup>,
  ): Promise<Pickup> {
    const pickupId = input.pickupId.toLowerCase();

    return this.runOnce(
      session,
      input,
      [...content, pickupId, input.expectedRevision],
      async (change) => {
        const pickup = await change.transaction.findPickup(
          change.access,
          pickupId,
        );

        if (!pickup) {
          throw notFound('This request does not exist');
        }

        requireOpenPickup(pickup);

        if (pickup.revision !== input.expectedRevision) {
          throw conflict(
            ErrorCodes.PICKUP_CHANGED,
            'This request has changed since this page showed it',
          );
        }

        return work(pickup, change);
      },
    );
  }

  /**
   * Does something once per action ID. A repeat returns the request as it is
   * now. The shop is locked, so an order that is made from the request at the
   * same moment waits, and then finds it changed.
   */
  private runOnce(
    session: UserSession,
    { membershipId, actionId }: PickupAction,
    content: unknown[],
    work: (change: Change) => Promise<Pickup>,
  ): Promise<Pickup> {
    const fingerprint = fingerprintOf(content);

    return this.pickupRepository.runChange(async (transaction) => {
      const access = await this.authorizeShop.lockShop(
        transaction,
        session,
        (found) =>
          this.authorizeShop.requireAtShopAs(membershipId, found, ['counter']),
      );

      const existing = await transaction.findPickupAction(access, actionId);

      if (existing) {
        requireSameFingerprint(existing, fingerprint);

        return existing.pickup;
      }

      return work({
        access,
        transaction,
        action: {
          actionId,
          fingerprint,
          membershipId: access.membershipId,
          sessionId: session.session.id,
          at: new Date(),
        },
      });
    });
  }
}

function requireLater(pickupAt: Date, now: Date): void {
  if (pickupAt <= now) {
    throw badRequest('The agreed time must be later than now');
  }
}
