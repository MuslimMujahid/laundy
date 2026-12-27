import { Module } from '@nestjs/common';
import { REPORT_REPOSITORY } from '../../database/interfaces';
import { PrismaReportRepository } from '../../database/repositories';
import { ShopSessionModule } from '../shop-session/shop-session.module';
import { ReportsController } from './reports.controller';
import { FindReportService } from './services';

@Module({
  imports: [ShopSessionModule],
  controllers: [ReportsController],
  providers: [
    { provide: REPORT_REPOSITORY, useClass: PrismaReportRepository },
    FindReportService,
  ],
})
export class ReportsModule {}
