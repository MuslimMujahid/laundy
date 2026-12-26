import { api } from "@/lib/services/api/api";
import type { ApiResponse } from "@/lib/services/api/api.types";

/** A browser that is registered as a computer in the shop, or was. */
export type ShopComputer = {
  id: string;
  name: string;
  registeredAt: string;
  registeredBy: string;
  /** Both null while it is registered. */
  removedAt: string | null;
  removedBy: string | null;
  /** Whether the person signed in on it. */
  isCurrent: boolean;
};

export type RegisterComputerVariables = {
  actionId: string;
  /** Who the page was opened by. */
  membershipId: string;
  name: string;
};

/** Sending it again changes nothing. */
export type RemoveComputerVariables = {
  computerId: string;
  membershipId: string;
};

export async function getComputers(): Promise<ApiResponse<ShopComputer[]>> {
  const response =
    await api.get<ApiResponse<ShopComputer[]>>("/shop-computers");

  return response.data;
}

/** The reply also gives this browser its key, in a cookie. */
export async function registerComputer(
  variables: RegisterComputerVariables,
): Promise<ApiResponse<ShopComputer>> {
  const response = await api.post<ApiResponse<ShopComputer>>(
    "/shop-computers",
    variables,
  );

  return response.data;
}

export async function removeComputer({
  computerId,
  ...body
}: RemoveComputerVariables): Promise<ApiResponse<ShopComputer>> {
  const response = await api.post<ApiResponse<ShopComputer>>(
    `/shop-computers/${computerId}/remove`,
    body,
  );

  return response.data;
}
