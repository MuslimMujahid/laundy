import { Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { StaffMember } from '../../../database/entities';
import {
  STAFF_REPOSITORY,
  type IStaffRepository,
} from '../../../database/interfaces';
import { AuthorizeShopService } from '../../shop-session/services';

@Injectable()
export class ListStaffService {
  constructor(
    @Inject(STAFF_REPOSITORY)
    private readonly staffRepository: IStaffRepository,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /** Everyone who works or worked at the shop, for an owner. */
  async list(session: UserSession): Promise<StaffMember[]> {
    return this.staffRepository.findStaff(
      await this.authorizeShop.owner(session),
    );
  }
}
