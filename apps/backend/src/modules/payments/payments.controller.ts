import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { AuthorizeShopService } from '../shop-session/services';
import { FindPhotoDto, SummarizeDayDto } from './dto';
import { FindPhotoService, SummarizeDayService } from './services';

/** For looking at payments. They are recorded with their ticket. */
@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly authorizeShop: AuthorizeShopService,
    private readonly summarizeDay: SummarizeDayService,
    private readonly findPhoto: FindPhotoService,
  ) {}

  /** For an owner, at the shop or elsewhere. */
  @Get('daily')
  async daily(
    @Session() session: UserSession,
    @Query() { membershipId, day }: SummarizeDayDto,
  ) {
    const access = this.authorizeShop.requireOwnerAs(
      membershipId,
      await this.authorizeShop.member(session),
    );

    return this.summarizeDay.summarize(access, day);
  }

  /** Only at the shop, because it can show a customer's name and bank. */
  @Get(':actionId/photo')
  async photo(
    @Session() session: UserSession,
    @Param('actionId', ParseUUIDPipe) actionId: string,
    @Query() { membershipId }: FindPhotoDto,
  ) {
    const access = this.authorizeShop.requireAtShopAs(
      membershipId,
      await this.authorizeShop.member(session),
      ['counter', 'owner'],
    );

    return this.findPhoto.find(access, actionId);
  }
}
