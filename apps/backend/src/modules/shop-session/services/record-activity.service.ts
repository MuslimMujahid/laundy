import { Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import {
  SHOP_ACCESS_REPOSITORY,
  type IShopAccessRepository,
} from '../../../database/interfaces';
import { idleExpiry } from '../../../shared/sessions';
import { AuthorizeShopService } from './authorize-shop.service';

@Injectable()
export class RecordActivityService {
  constructor(
    @Inject(SHOP_ACCESS_REPOSITORY)
    private readonly shopAccessRepository: IShopAccessRepository,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /**
   * Keeps a session at the shop going, because someone uses the computer. Lists
   * also refresh while nobody does, so other requests don't count.
   */
  async record(session: UserSession): Promise<void> {
    await this.authorizeShop.atShop(session, [
      'counter',
      'processing',
      'owner',
    ]);

    await this.shopAccessRepository.moveSessionEnd(
      session.session.id,
      idleExpiry(session.session.createdAt),
    );
  }
}
