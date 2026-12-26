import { api } from "@/lib/services/api/api";
import type { ApiResponse } from "@/lib/services/api/api.types";

/** What customers can read about the shop. Null for what isn't filled in. */
export type ShopTexts = {
  address: string | null;
  phone: string | null;
  terms: string | null;
};

export type ShopDetails = ShopTexts & {
  /** 0 if nothing was ever filled in. */
  version: number;
  setAt: string | null;
  /** The owner who set them. */
  staffName: string | null;
};

export type SetShopDetailsVariables = ShopTexts & {
  actionId: string;
  membershipId: string;
  expectedVersion: number;
};

export async function getShopDetails(): Promise<ApiResponse<ShopDetails>> {
  const response = await api.get<ApiResponse<ShopDetails>>("/shop-details");

  return response.data;
}

export async function setShopDetails(
  variables: SetShopDetailsVariables,
): Promise<ApiResponse<ShopDetails>> {
  const response = await api.post<ApiResponse<ShopDetails>>(
    "/shop-details",
    variables,
  );

  return response.data;
}
