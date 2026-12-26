import { Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { StaffMember } from '../../../database/entities';
import { fingerprintOf, requireSameFingerprint } from '../../../shared/actions';
import { conflict, ErrorCodes } from '../../../shared/errors';
import { AuthorizeShopService } from '../../shop-session/services';
import { ChangeStaffService } from './change-staff.service';
import { findMember } from './find-member';

export type ResetSecondFactorInput = {
  /** Who the page was opened by. */
  membershipId: string;
  /** Whose second factor ends. Owners may also reset their own. */
  staffId: string;
  actionId: string;
};

@Injectable()
export class ResetSecondFactorService {
  constructor(
    private readonly changeStaff: ChangeStaffService,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /**
   * Ends someone's two-step sign-in once per action ID, for a new or lost
   * phone, and returns them as they are now.
   */
  reset(
    session: UserSession,
    { membershipId, staffId, actionId }: ResetSecondFactorInput,
  ): Promise<StaffMember> {
    const fingerprint = fingerprintOf([
      'staff.reset-second-factor',
      staffId.toLowerCase(),
    ]);

    return this.changeStaff.asOwner(
      session,
      membershipId,
      async ({ change, access, author }) => {
        this.authorizeShop.requireSecondFactor(access);

        const member = await findMember(change, access, staffId);
        const existing = await change.findStaffAction(access, actionId);

        if (existing) {
          requireSameFingerprint(existing, fingerprint);

          return member;
        }

        if (!member.secondFactor) {
          throw conflict(
            ErrorCodes.STAFF_CHANGED,
            "This person's two-step sign-in is already off",
          );
        }

        return change.resetSecondFactor(access, member, {
          author,
          action: { actionId, fingerprint },
        });
      },
    );
  }
}
