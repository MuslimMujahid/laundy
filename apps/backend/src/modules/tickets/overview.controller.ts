import { Controller, Get, Query } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { AuthorizeShopService } from '../shop-session/services';
import { FindOverviewDto } from './dto';
import { FindOverviewService } from './services';

/** The only thing about tickets that an owner can see from elsewhere. */
@Controller('overview')
export class OverviewController {
  constructor(
    private readonly authorizeShop: AuthorizeShopService,
    private readonly findOverview: FindOverviewService,
  ) {}

  @Get()
  async find(
    @Session() session: UserSession,
    @Query() { membershipId }: FindOverviewDto,
  ) {
    const access = this.authorizeShop.requireOwnerAs(
      membershipId,
      await this.authorizeShop.member(session),
    );

    return this.findOverview.find(access);
  }
}
