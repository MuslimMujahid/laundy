import { api } from "@/lib/services/api/api";
import type { ApiResponse } from "@/lib/services/api/api.types";
import type { Language } from "@/lib/i18n";
import type { DeliveryFee } from "@/lib/services/api/delivery/delivery.api";
import type { Promo } from "@/lib/services/api/promos/promos.api";

export type StaffRole = "counter" | "processing" | "owner";

/** Only a web-only shop lets the server approve payments. */
export type OperatingMode = "web" | "mobile" | "hybrid";

/**
 * The records came back from a backup. What was saved between the two times is
 * missing.
 */
export type Recovery = { recordsUntil: string; startedAt: string };

export type NoticedRecovery = Recovery & {
  /** Whether some tickets still have to be checked after it. */
  hasUncheckedTickets: boolean;
};

export type ShopSession = {
  shop: {
    id: string;
    name: string;
    timeZone: string;
    operatingMode: OperatingMode;
    /** Whether customers can get WhatsApp messages. */
    sendsWhatsapp: boolean;
    /** Whether new orders can be brought to the customer. */
    offersDelivery: boolean;
    /** Whether customers can ask to have their laundry fetched. */
    offersPickup: boolean;
    /** Whether some still wait, also after the shop stopped offering it. */
    hasOpenPickups: boolean;
  };
  /** Identifies the signed-in person at this shop. */
  membershipId: string;
  /** What that person is called. */
  staffName: string;
  roles: StaffRole[];
  /** What they chose to read Laundy in. Null if they never did. */
  language: Language | null;
  context: "shop" | "remote";
  /** The computer they signed in on. Null elsewhere. */
  computerName: string | null;
  /** After how long without input the session ends. Null elsewhere. */
  idleMinutes: number | null;
  /** Whether they signed in with a code too. */
  secondFactor: boolean;
  /** The oldest first. Stays for a while after the last ticket is checked. */
  recoveries: NoticedRecovery[];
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
  /** What can be given on a new order today. */
  promos: Promo[];
  /** What it can cost to be brought. Null if the shop doesn't do that. */
  deliveryFees: DeliveryFee[] | null;
  /**
   * What it can cost to be fetched, for an order that was. Empty if the owner
   * keeps no fees any more.
   */
  pickupFees: DeliveryFee[];
};

/** The prices as the owner sees them. */
export type PriceList = Pick<CurrentRates, "version" | "services"> & {
  /** Null for a shop without prices. Its version is 0. */
  setAt: string | null;
  /** Null for the prices that were made when the shop was set up. */
  staffName: string | null;
};

export type SetPricesVariables = {
  actionId: string;
  membershipId: string;
  expectedVersion: number;
  /** Every current service that stays. One left out is no longer offered. */
  prices: Pick<ServiceRate, "serviceId" | "amountIdr">[];
  newServices: Pick<ServiceRate, "label" | "unit" | "amountIdr">[];
};

export async function getShopSession(): Promise<ApiResponse<ShopSession>> {
  const response = await api.get<ApiResponse<ShopSession>>("/shop-session");

  return response.data;
}

export type SetLanguageVariables = {
  membershipId: string;
  language: Language;
};

export async function setLanguage(
  variables: SetLanguageVariables,
): Promise<void> {
  await api.put("/shop-session/language", variables);
}

/** Says that someone uses the computer, which keeps the session going. */
export async function reportActivity(): Promise<void> {
  await api.post("/shop-session/activity", {});
}

export async function getCurrentRates(): Promise<ApiResponse<CurrentRates>> {
  const response = await api.get<ApiResponse<CurrentRates>>("/rates/current");

  return response.data;
}

export async function getPriceList(): Promise<ApiResponse<PriceList>> {
  const response = await api.get<ApiResponse<PriceList>>("/rates");

  return response.data;
}

export async function setPrices(
  variables: SetPricesVariables,
): Promise<ApiResponse<PriceList>> {
  const response = await api.post<ApiResponse<PriceList>>("/rates", variables);

  return response.data;
}
