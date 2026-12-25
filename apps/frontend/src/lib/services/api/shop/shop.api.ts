import { api } from "@/lib/services/api/api";
import type { ApiResponse } from "@/lib/services/api/api.types";

export type StaffRole = "counter" | "processing" | "owner";

/** Only a web-only shop lets the server approve payments. */
export type OperatingMode = "web" | "mobile" | "hybrid";

export type ShopSession = {
  shop: {
    id: string;
    name: string;
    timeZone: string;
    operatingMode: OperatingMode;
  };
  /** Identifies the signed-in person at this shop. */
  membershipId: string;
  roles: StaffRole[];
  context: "shop" | "remote";
};

export type ServiceUnit = "kg" | "piece";

export type ServiceRate = {
  serviceId: string;
  label: string;
  unit: ServiceUnit;
  amountIdr: number;
};

export type CurrentRates = {
  version: number;
  services: ServiceRate[];
};

export async function getShopSession(): Promise<ApiResponse<ShopSession>> {
  const response = await api.get<ApiResponse<ShopSession>>("/shop-session");

  return response.data;
}

export async function getCurrentRates(): Promise<ApiResponse<CurrentRates>> {
  const response = await api.get<ApiResponse<CurrentRates>>("/rates/current");

  return response.data;
}
