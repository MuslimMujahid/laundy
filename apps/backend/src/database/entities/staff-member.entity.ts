import type { Membership, User } from '../../generated/prisma/client';
import type { StaffRole } from './shop-access.entity';

/** Someone who works at a shop, or did. */
export type StaffMember = {
  membershipId: Membership['id'];
  userId: User['id'];
  name: User['name'];
  email: User['email'];
  /** In the order of the enum, never empty. */
  roles: StaffRole[];
  active: Membership['active'];
  revision: Membership['revision'];
  /** False until they have chosen a password with a link. */
  hasPassword: boolean;
  /** Whether signing in also takes a code from their authenticator app. */
  secondFactor: boolean;
};
