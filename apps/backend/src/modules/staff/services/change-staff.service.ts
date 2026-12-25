import { Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { ShopAccess, StaffMember } from '../../../database/entities';
import {
  STAFF_REPOSITORY,
  type IStaffRepository,
  type IStaffTransaction,
  type StaffChangeAuthor,
} from '../../../database/interfaces';
import { conflict, ErrorCodes } from '../../../shared/errors';
import { AuthorizeShopService } from '../../shop-session/services';
import { findMember } from './find-member';

type StaffChangeContext = {
  change: IStaffTransaction;
  access: ShopAccess;
  author: NonNullable<StaffChangeAuthor>;
};

/** What every change that an owner makes to the staff has in common. */
@Injectable()
export class ChangeStaffService {
  constructor(
    @Inject(STAFF_REPOSITORY)
    private readonly staffRepository: IStaffRepository,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /** Runs `work` for an owner while no other change at the shop can happen. */
  asOwner<T>(
    session: UserSession,
    membershipId: string,
    work: (context: StaffChangeContext) => Promise<T>,
  ): Promise<T> {
    return this.staffRepository.runStaffChange(async (change) => {
      const access = await this.authorizeShop.lockShop(
        change,
        session,
        (found) => this.authorizeShop.requireOwnerAs(membershipId, found),
      );

      return work({
        change,
        access,
        author: {
          membershipId: access.membershipId,
          sessionId: session.session.id,
        },
      });
    });
  }

  /**
   * Someone else at the owner's shop. If owners could end their own access, a
   * shop could be left without anyone who can give it back.
   */
  async findOther(
    { change, access }: Pick<StaffChangeContext, 'change' | 'access'>,
    membershipId: string,
  ): Promise<StaffMember> {
    const member = await findMember(change, access, membershipId);

    if (member.membershipId === access.membershipId) {
      throw conflict(
        ErrorCodes.OWN_ACCESS,
        'Only another owner can change your access',
      );
    }

    return member;
  }
}
