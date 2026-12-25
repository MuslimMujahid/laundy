import type { ShopScope, StaffMember } from '../../../database/entities';
import type { IStaffTransaction } from '../../../database/interfaces';
import { notFound } from '../../../shared/errors';

export async function findMember(
  change: IStaffTransaction,
  scope: ShopScope,
  membershipId: string,
): Promise<StaffMember> {
  const member = await change.findStaffMember(scope, membershipId);

  if (!member) {
    throw notFound('Nobody at this shop has this ID');
  }

  return member;
}
