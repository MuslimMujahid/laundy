import { api } from "@/lib/services/api/api";
import type { ApiResponse } from "@/lib/services/api/api.types";
import type { StaffRole } from "@/lib/services/api/shop/shop.api";

/** Someone who works at the shop, or did. */
export type StaffMember = {
  membershipId: string;
  name: string;
  email: string;
  roles: StaffRole[];
  active: boolean;
  /** Without a password nobody can sign in, so they need a link. */
  signIn: "ready" | "no_password";
  /** Whether signing in also takes a code from their phone. */
  secondFactor: boolean;
  revision: number;
};

export type AddStaffMemberVariables = {
  actionId: string;
  /** Who the page was opened by. */
  membershipId: string;
  name: string;
  email: string;
  roles: StaffRole[];
};

export type ChangeAccessVariables = {
  /** Whose access changes. */
  staffId: string;
  actionId: string;
  membershipId: string;
  expectedRevision: number;
  /** Everything they may do from now on. */
  roles: StaffRole[];
  active: boolean;
};

export type CreatePasswordLinkVariables = {
  staffId: string;
  membershipId: string;
};

export type ResetSecondFactorVariables = {
  staffId: string;
  actionId: string;
  membershipId: string;
};

export type PasswordLink = { token: string; expiresAt: string };

export async function getStaff(): Promise<ApiResponse<StaffMember[]>> {
  const response = await api.get<ApiResponse<StaffMember[]>>("/staff");

  return response.data;
}

export async function addStaffMember(
  variables: AddStaffMemberVariables,
): Promise<ApiResponse<StaffMember>> {
  const response = await api.post<ApiResponse<StaffMember>>(
    "/staff",
    variables,
  );

  return response.data;
}

export async function changeAccess({
  staffId,
  ...body
}: ChangeAccessVariables): Promise<ApiResponse<StaffMember>> {
  const response = await api.post<ApiResponse<StaffMember>>(
    `/staff/${staffId}/access`,
    body,
  );

  return response.data;
}

export async function resetSecondFactor({
  staffId,
  ...body
}: ResetSecondFactorVariables): Promise<ApiResponse<StaffMember>> {
  const response = await api.post<ApiResponse<StaffMember>>(
    `/staff/${staffId}/second-factor/reset`,
    body,
  );

  return response.data;
}

export async function createPasswordLink({
  staffId,
  ...body
}: CreatePasswordLinkVariables): Promise<ApiResponse<PasswordLink>> {
  const response = await api.post<ApiResponse<PasswordLink>>(
    `/staff/${staffId}/password-link`,
    body,
  );

  return response.data;
}
