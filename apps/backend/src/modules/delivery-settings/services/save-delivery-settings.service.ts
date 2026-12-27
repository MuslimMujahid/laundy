import { Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { DeliveryFee, DeliverySettings } from '../../../database/entities';
import {
  DELIVERY_SETTINGS_REPOSITORY,
  type IDeliverySettingsRepository,
} from '../../../database/interfaces';
import { fingerprintOf, requireSameFingerprint } from '../../../shared/actions';
import { ErrorCodes, badRequest, conflict } from '../../../shared/errors';
import { AuthorizeShopService } from '../../shop-session/services';

export type SaveDeliverySettingsInput = {
  /** Who the page was opened by. */
  membershipId: string;
  actionId: string;
  expectedVersion: number;
  offersDelivery: boolean;
  offersPickup: boolean;
  fees: Omit<DeliveryFee, 'id'>[];
};

@Injectable()
export class SaveDeliverySettingsService {
  constructor(
    @Inject(DELIVERY_SETTINGS_REPOSITORY)
    private readonly settingsRepository: IDeliverySettingsRepository,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /**
   * Saves the settings once per action ID, and returns the current ones. Intake
   * locks the shop too, so an order is saved either before this or with it.
   */
  save(
    session: UserSession,
    input: SaveDeliverySettingsInput,
  ): Promise<DeliverySettings> {
    const { actionId, expectedVersion, offersDelivery, offersPickup, fees } =
      input;

    const fingerprint = fingerprintOf([
      'delivery-settings',
      expectedVersion,
      offersDelivery,
      fees.map(({ name, amountIdr }) => [name, amountIdr]),
      offersPickup,
    ]);

    return this.settingsRepository.runChange(async (change) => {
      const access = await this.authorizeShop.lockShop(
        change,
        session,
        (found) => this.authorizeShop.requireOwnerAs(input.membershipId, found),
      );

      const current = await change.findDeliverySettings(access);
      const existing = await change.findSettingsAction(access, actionId);

      if (existing && current) {
        requireSameFingerprint(existing, fingerprint);

        return current;
      }

      if ((current?.version ?? 0) !== expectedVersion) {
        throw conflict(
          ErrorCodes.DELIVERY_CHANGED,
          'The delivery settings have changed since this page showed them',
        );
      }

      requireValidFees(fees, offersDelivery || offersPickup);

      await change.saveSettings(access, {
        version: expectedVersion + 1,
        offersDelivery,
        offersPickup,
        fees: fees.map(({ name, amountIdr }) => ({ name, amountIdr })),
        membershipId: access.membershipId,
        sessionId: session.session.id,
        actionId,
        fingerprint,
      });

      const saved = await change.findDeliverySettings(access);

      if (!saved) {
        throw new Error('The new delivery settings could not be read back');
      }

      return saved;
    });
  }
}

function requireValidFees(
  fees: SaveDeliverySettingsInput['fees'],
  isNeeded: boolean,
): void {
  if (isNeeded && fees.length === 0) {
    throw badRequest('Home delivery and home pickup need at least one fee');
  }

  const names = fees.map(({ name }) => name.toLowerCase());

  if (new Set(names).size < names.length) {
    throw badRequest('Two fees have the same name');
  }
}
