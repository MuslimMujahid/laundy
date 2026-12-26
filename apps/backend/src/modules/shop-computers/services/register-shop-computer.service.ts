import { Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { ShopComputer } from '../../../database/entities';
import {
  SHOP_COMPUTER_REPOSITORY,
  type IShopComputerRepository,
} from '../../../database/interfaces';
import { fingerprintOf, requireSameFingerprint } from '../../../shared/actions';
import { conflict, ErrorCodes } from '../../../shared/errors';
import {
  createShopComputerKey,
  hashShopComputerKey,
} from '../../../shared/sessions';
import { AuthorizeShopService } from '../../shop-session/services';

export type RegisterShopComputerInput = {
  /** Who the page was opened by. */
  membershipId: string;
  actionId: string;
  name: string;
};

/** The key is for the browser's cookie only. It can't be read again. */
export type RegisteredShopComputer = { computer: ShopComputer; key: string };

@Injectable()
export class RegisterShopComputerService {
  constructor(
    @Inject(SHOP_COMPUTER_REPOSITORY)
    private readonly computerRepository: IShopComputerRepository,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /**
   * Registers the browser in use once per action ID. A repeat gets a new key,
   * because the reply with the first one may have been lost.
   */
  register(
    session: UserSession,
    { membershipId, actionId, name }: RegisterShopComputerInput,
  ): Promise<RegisteredShopComputer> {
    const fingerprint = fingerprintOf(['computer.register', name]);
    const key = createShopComputerKey();
    const keyHash = hashShopComputerKey(key);

    return this.computerRepository.runChange(async (change) => {
      const access = await this.authorizeShop.lockShop(
        change,
        session,
        (found) => this.authorizeShop.requireOwnerAs(membershipId, found),
      );

      this.authorizeShop.requireSecondFactor(access);

      if (access.computer) {
        throw conflict(
          ErrorCodes.CONFLICT,
          'This computer is already registered',
        );
      }

      const existing = await change.findAction(access, actionId);

      if (!existing) {
        const computer = await change.register(access, {
          name,
          keyHash,
          author: {
            membershipId: access.membershipId,
            sessionId: session.session.id,
          },
          actionId,
          fingerprint,
        });

        return { computer, key };
      }

      requireSameFingerprint(existing, fingerprint);

      const computer = await change.find(access, existing.id);

      if (!computer || computer.removedAt) {
        throw conflict(
          ErrorCodes.CONFLICT,
          'This computer has been removed. Register it again',
        );
      }

      await change.replaceKey(existing.id, keyHash);

      return { computer, key };
    });
  }
}
