import { Controller, Get, Query } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { AuthorizeShopService } from '../shop-session/services';
import { FindReportDto } from './dto';
import { FindReportService } from './services';

/** For an owner, at the shop or elsewhere. */
@Controller('reports')
export class ReportsController {
  constructor(
    private readonly authorizeShop: AuthorizeShopService,
    private readonly findReport: FindReportService,
  ) {}

  @Get()
  async find(
    @Session() session: UserSession,
    @Query() { membershipId, period, day, from = '', to = '' }: FindReportDto,
  ) {
    const access = this.authorizeShop.requireOwnerAs(
      membershipId,
      await this.authorizeShop.member(session),
    );

    return this.findReport.find(
      access,
      period === 'custom' ? { period, from, to } : { period, day },
    );
  }
}
