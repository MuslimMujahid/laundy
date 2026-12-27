import { Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import {
  SHOP_ACCESS_REPOSITORY,
  type IShopAccessRepository,
} from '../../../database/interfaces';
import type { SetShopLanguageDto } from '../dto';
import { AuthorizeShopService } from './authorize-shop.service';

@Injectable()
export class SetShopLanguageService {
  constructor(
    @Inject(SHOP_ACCESS_REPOSITORY)
    private readonly shopAccessRepository: IShopAccessRepository,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /** For the whole shop and its customers. Doing it twice changes nothing. */
  async set(
    session: UserSession,
    { membershipId, language }: SetShopLanguageDto,
  ): Promise<void> {
    const access = this.authorizeShop.requireOwnerAs(
      membershipId,
      await this.authorizeShop.member(session),
    );

    await this.shopAccessRepository.setLanguage(access, language);
  }
}
