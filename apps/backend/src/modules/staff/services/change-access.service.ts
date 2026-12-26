import { Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { StaffMember, StaffRole } from '../../../database/entities';
import { fingerprintOf, requireSameFingerprint } from '../../../shared/actions';
import { badRequest, conflict, ErrorCodes } from '../../../shared/errors';
import { AuthorizeShopService } from '../../shop-session/services';
import { ChangeStaffService } from './change-staff.service';

export type ChangeAccessInput = {
  /** Who the page was opened by. */
  membershipId: string;
  /** Whose access changes. */
  staffId: string;
  actionId: string;
  expectedRevision: number;
  /** Everything they may do from now on. */
  roles: StaffRole[];
  active: boolean;
};

@Injectable()
export class ChangeAccessService {
  constructor(
    private readonly changeStaff: ChangeStaffService,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /**
   * Sets what someone may do once per action ID, and returns them as they are
   * now. Someone who isn't active any more is signed out everywhere.
   */
  change(
    session: UserSession,
    { membershipId, staffId, actionId, ...input }: ChangeAccessInput,
  ): Promise<StaffMember> {
    const { expectedRevision, active } = input;
    const roles = [...input.roles].sort();

    const fingerprint = fingerprintOf([
      'staff.access',
      staffId.toLowerCase(),
      expectedRevision,
      roles,
      active,
    ]);

    return this.changeStaff.asOwner(
      session,
      membershipId,
      async ({ change, access, author }) => {
        const member = await this.changeStaff.findOther(
          { change, access },
          staffId,
        );

        const existing = await change.findStaffAction(access, actionId);

        if (existing) {
          requireSameFingerprint(existing, fingerprint);

          return member;
        }

        if (member.revision !== expectedRevision) {
          throw conflict(
            ErrorCodes.STAFF_CHANGED,
            "This person's access has changed since this page showed it",
          );
        }

        const hasSameRoles = [...member.roles].sort().join() === roles.join();

        if (hasSameRoles && member.active === active) {
          throw badRequest('Nothing has changed');
        }

        const wasOwner = member.active && member.roles.includes('owner');

        if (active && roles.includes('owner') && !wasOwner) {
          this.authorizeShop.requireSecondFactor(access);
        }

        return change.saveStaffAccess(access, member, {
          roles,
          active,
          author,
          action: { actionId, fingerprint },
        });
      },
    );
  }
}
