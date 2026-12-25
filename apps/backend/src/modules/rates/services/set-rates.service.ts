import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { CurrentRates, ServiceRate } from '../../../database/entities';
import {
  RATE_REPOSITORY,
  type IRateRepository,
} from '../../../database/interfaces';
import { fingerprintOf, requireSameFingerprint } from '../../../shared/actions';
import { ApiException, badRequest, ErrorCodes } from '../../../shared/errors';
import { AuthorizeShopService } from '../../shop-session/services';

export type SetRatesInput = {
  /** Who the page was opened by. */
  membershipId: string;
  actionId: string;
  expectedVersion: number;
  prices: Pick<ServiceRate, 'serviceId' | 'amountIdr'>[];
  newServices: Pick<ServiceRate, 'label' | 'unit' | 'amountIdr'>[];
};

const MAX_SERVICES = 100;

/** Refuses a list that is the same as the current one, or that isn't valid. */
function requireValidList(
  current: ServiceRate[],
  { prices, newServices }: Pick<SetRatesInput, 'prices' | 'newServices'>,
): void {
  const currentById = new Map(current.map((rate) => [rate.serviceId, rate]));
  const serviceCount = prices.length + newServices.length;

  if (serviceCount === 0 || serviceCount > MAX_SERVICES) {
    throw badRequest(`Offer at least 1 and at most ${MAX_SERVICES} services`);
  }

  const keptLabels = prices.map(({ serviceId }) => {
    const service = currentById.get(serviceId);

    if (!service) {
      throw badRequest('A price is for a service that is not offered now');
    }

    return service.label;
  });

  const labels = [...keptLabels, ...newServices.map(({ label }) => label)].map(
    (label) => label.toLowerCase(),
  );

  // Also refuses a service that is in the list twice.
  if (new Set(labels).size < labels.length) {
    throw badRequest('Two services have the same name');
  }

  const isUnchanged =
    newServices.length === 0 &&
    prices.length === current.length &&
    prices.every(
      ({ serviceId, amountIdr }) =>
        currentById.get(serviceId)?.amountIdr === amountIdr,
    );

  if (isUnchanged) {
    throw badRequest('Nothing has changed');
  }
}

@Injectable()
export class SetRatesService {
  constructor(
    @Inject(RATE_REPOSITORY)
    private readonly rateRepository: IRateRepository,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /**
   * Saves a new price list once per action ID, and returns the current one.
   * Intake locks the shop too, so an order is quoted from the list before this
   * one or from the new one, never from both.
   */
  set(session: UserSession, input: SetRatesInput): Promise<CurrentRates> {
    const prices = input.prices.map(({ serviceId, amountIdr }) => ({
      serviceId: serviceId.toLowerCase(),
      amountIdr,
    }));

    const { actionId, expectedVersion, newServices } = input;

    const fingerprint = fingerprintOf([
      expectedVersion,
      prices.map(({ serviceId, amountIdr }) => [serviceId, amountIdr]),
      newServices.map(({ label, unit, amountIdr }) => [label, unit, amountIdr]),
    ]);

    return this.rateRepository.runRateChange(async (change) => {
      const readAccess = async () =>
        this.authorizeShop.requireOwnerAs(
          input.membershipId,
          await change.findAccess(session.session.id, session.user.id),
        );

      await change.lockShop(await readAccess());

      // Another owner may have taken the role away during the wait.
      const access = await readAccess();
      const current = await change.findCurrentRates(access);
      const existing = await change.findRateListAction(access, actionId);

      if (existing && current) {
        requireSameFingerprint(existing, fingerprint);

        return current;
      }

      if ((current?.version ?? 0) !== expectedVersion) {
        throw new ApiException({
          code: ErrorCodes.RATES_CHANGED,
          message: 'The prices have changed since this page showed them',
          status: HttpStatus.CONFLICT,
        });
      }

      requireValidList(current?.rates ?? [], { prices, newServices });

      await change.createRateList(access, {
        version: expectedVersion + 1,
        prices,
        newServices,
        membershipId: access.membershipId,
        sessionId: session.session.id,
        actionId,
        fingerprint,
      });

      const saved = await change.findCurrentRates(access);

      if (!saved) {
        throw new Error('The new price list could not be read back');
      }

      return saved;
    });
  }
}
