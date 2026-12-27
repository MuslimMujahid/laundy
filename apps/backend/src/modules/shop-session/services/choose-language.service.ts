import { Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import {
  SHOP_ACCESS_REPOSITORY,
  type IShopAccessRepository,
} from '../../../database/interfaces';
import type { ChooseLanguageDto } from '../dto';
import { AuthorizeShopService } from './authorize-shop.service';

@Injectable()
export class ChooseLanguageService {
  constructor(
    @Inject(SHOP_ACCESS_REPOSITORY)
    private readonly shopAccessRepository: IShopAccessRepository,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /** Everyone chooses only for themselves. Doing it twice changes nothing. */
  async choose(
    session: UserSession,
    { membershipId, language }: ChooseLanguageDto,
  ): Promise<void> {
    const access = this.authorizeShop.requireMemberAs(
      membershipId,
      await this.authorizeShop.member(session),
    );

    await this.shopAccessRepository.setLanguage(access, language);
  }
}
