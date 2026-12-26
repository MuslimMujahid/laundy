import { Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { StaffMember, StaffRole } from '../../../database/entities';
import { fingerprintOf, requireSameFingerprint } from '../../../shared/actions';
import { conflict, ErrorCodes } from '../../../shared/errors';
import { AuthorizeShopService } from '../../shop-session/services';
import { ChangeStaffService } from './change-staff.service';
import { findMember } from './find-member';

export type AddStaffMemberInput = {
  /** Who the page was opened by. */
  membershipId: string;
  actionId: string;
  name: string;
  email: string;
  roles: StaffRole[];
};

@Injectable()
export class AddStaffMemberService {
  constructor(
    private readonly changeStaff: ChangeStaffService,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /** Adds someone once per action ID, and returns them as they are now. */
  add(
    session: UserSession,
    { membershipId, actionId, name, email, ...input }: AddStaffMemberInput,
  ): Promise<StaffMember> {
    const roles = [...input.roles].sort();
    const fingerprint = fingerprintOf(['staff.add', name, email, roles]);

    return this.changeStaff.asOwner(
      session,
      membershipId,
      async ({ change, access, author }) => {
        const existing = await change.findStaffAction(access, actionId);

        if (existing) {
          requireSameFingerprint(existing, fingerprint);

          return findMember(change, access, existing.membershipId);
        }

        if (roles.includes('owner')) {
          this.authorizeShop.requireSecondFactor(access);
        }

        if (await change.isEmailInUse(email)) {
          throw conflict(
            ErrorCodes.EMAIL_TAKEN,
            'Someone already signs in with this email address',
          );
        }

        return change.addStaffMember(access, {
          name,
          email,
          roles,
          author,
          action: { actionId, fingerprint },
        });
      },
    );
  }
}
