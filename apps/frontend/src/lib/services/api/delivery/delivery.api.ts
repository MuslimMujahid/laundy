import { api } from "@/lib/services/api/api";
import type { ApiResponse } from "@/lib/services/api/api.types";

/** What an order pays to be fetched, brought or both. It never changes. */
export type DeliveryFee = { id: string; name: string; amountIdr: number };

/** What the shop offers besides the counter, as its owner sees it. */
export type DeliverySettings = {
  /** 0 for a shop that never saved any. */
  version: number;
  offersDelivery: boolean;
  offersPickup: boolean;
  fees: DeliveryFee[];
  savedAt: string | null;
  staffName: string | null;
};

export type SaveDeliverySettingsVariables = {
  actionId: string;
  /** Who the page was opened by. */
  membershipId: string;
  expectedVersion: number;
  offersDelivery: boolean;
  offersPickup: boolean;
  fees: Omit<DeliveryFee, "id">[];
};

/** Someone of the shop who can take an order along. */
export type Courier = { membershipId: string; name: string };

export async function getDeliverySettings(
  membershipId: string,
): Promise<ApiResponse<DeliverySettings>> {
  const response = await api.get<ApiResponse<DeliverySettings>>(
    "/delivery-settings",
    { params: { membershipId } },
  );

  return response.data;
}

export async function saveDeliverySettings(
  variables: SaveDeliverySettingsVariables,
): Promise<ApiResponse<DeliverySettings>> {
  const response = await api.post<ApiResponse<DeliverySettings>>(
    "/delivery-settings",
    variables,
  );

  return response.data;
}

export async function getCouriers(
  membershipId: string,
): Promise<ApiResponse<Courier[]>> {
  const response = await api.get<ApiResponse<Courier[]>>("/couriers", {
    params: { membershipId },
  });

  return response.data;
}
