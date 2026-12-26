import { Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { conflict, ErrorCodes } from '../../../shared/errors';
import { AuthorizeShopService } from '../../shop-session/services';
import { ChangeStaffService } from './change-staff.service';
import { passwordLinkExpiry } from './password-link-expiry';

/** The only time that the token can be read. */
export type PasswordLink = { token: string; expiresAt: Date };

@Injectable()
export class CreatePasswordLinkService {
  constructor(
    private readonly changeStaff: ChangeStaffService,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /** Lets someone choose a password, once. Ends their earlier links. */
  create(
    session: UserSession,
    { membershipId, staffId }: { membershipId: string; staffId: string },
  ): Promise<PasswordLink> {
    return this.changeStaff.asOwner(
      session,
      membershipId,
      async ({ change, access, author }) => {
        const member = await this.changeStaff.findOther(
          { change, access },
          staffId,
        );

        if (!member.active) {
          throw conflict(
            ErrorCodes.STAFF_CHANGED,
            'This person is deactivated, so they can have no password link',
          );
        }

        // Whoever opens it can also set up two-step sign-in.
        if (member.roles.includes('owner')) {
          this.authorizeShop.requireSecondFactor(access);
        }

        const expiresAt = passwordLinkExpiry();

        const token = await change.createPasswordLink(access, member, {
          author,
          expiresAt,
        });

        return { token, expiresAt };
      },
    );
  }
}
