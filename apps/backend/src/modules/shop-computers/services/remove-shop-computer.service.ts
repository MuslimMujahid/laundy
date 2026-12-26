import { Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { ShopComputer } from '../../../database/entities';
import {
  SHOP_COMPUTER_REPOSITORY,
  type IShopComputerRepository,
} from '../../../database/interfaces';
import { notFound } from '../../../shared/errors';
import { AuthorizeShopService } from '../../shop-session/services';

@Injectable()
export class RemoveShopComputerService {
  constructor(
    @Inject(SHOP_COMPUTER_REPOSITORY)
    private readonly computerRepository: IShopComputerRepository,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /** Ends the access of everyone who is signed in on it. Repeats do nothing. */
  remove(
    session: UserSession,
    { membershipId, computerId }: { membershipId: string; computerId: string },
  ): Promise<{ computer: ShopComputer; currentId: string | null }> {
    return this.computerRepository.runChange(async (change) => {
      const access = await this.authorizeShop.lockShop(
        change,
        session,
        (found) => this.authorizeShop.requireOwnerAs(membershipId, found),
      );

      const computer = await change.find(access, computerId);

      if (!computer) {
        throw notFound('No computer of this shop has this ID');
      }

      return {
        computer: computer.removedAt
          ? computer
          : await change.remove(computerId, {
              membershipId: access.membershipId,
              sessionId: session.session.id,
            }),
        currentId: access.computer?.id ?? null,
      };
    });
  }
}
