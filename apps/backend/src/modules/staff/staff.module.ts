import { Module } from '@nestjs/common';
import { STAFF_REPOSITORY } from '../../database/interfaces';
import { PrismaStaffRepository } from '../../database/repositories';
import { ShopSessionModule } from '../shop-session/shop-session.module';
import {
  AddStaffMemberService,
  ChangeAccessService,
  ChangeStaffService,
  CreatePasswordLinkService,
  ListStaffService,
  ResetSecondFactorService,
  SetUpShopService,
} from './services';
import { StaffController } from './staff.controller';

@Module({
  imports: [ShopSessionModule],
  controllers: [StaffController],
  providers: [
    { provide: STAFF_REPOSITORY, useClass: PrismaStaffRepository },
    AddStaffMemberService,
    ChangeAccessService,
    ChangeStaffService,
    CreatePasswordLinkService,
    ListStaffService,
    ResetSecondFactorService,
    SetUpShopService,
  ],
})
export class StaffModule {}
