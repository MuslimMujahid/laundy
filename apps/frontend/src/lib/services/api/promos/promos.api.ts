import { api } from "@/lib/services/api/api";
import type { ApiResponse } from "@/lib/services/api/api.types";

/** What a promo takes off, and when. None of it ever changes. */
export type Promo = {
  id: string;
  name: string;
  /** Either this or `amountIdr`. */
  percent: number | null;
  amountIdr: number | null;
  /** For the services that it applies to, before the discount. */
  minimumIdr: number | null;
  /** The services that it applies to. None means the whole order. */
  services: { serviceId: string; label: string }[];
  /** Days on the shop's calendar, such as "2026-12-28", both included. */
  firstDay: string | null;
  lastDay: string | null;
};

/** A promo as its owner sees it. */
export type OwnedPromo = Promo & {
  createdAt: string;
  createdBy: string;
  /** Both null until an owner ends it. */
  endedAt: string | null;
  endedBy: string | null;
  /** By the shop's clock when the server answered. */
  state: "running" | "planned" | "over";
};

export type CreatePromoVariables = {
  actionId: string;
  /** Who the page was opened by. */
  membershipId: string;
  name: string;
  percent?: number;
  amountIdr?: number;
  minimumIdr?: number;
  serviceIds: string[];
  firstDay?: string;
  lastDay?: string;
};

/** Sending it again changes nothing. */
export type EndPromoVariables = { promoId: string; membershipId: string };

export async function getPromos(
  membershipId: string,
): Promise<ApiResponse<OwnedPromo[]>> {
  const response = await api.get<ApiResponse<OwnedPromo[]>>("/promos", {
    params: { membershipId },
  });

  return response.data;
}

export async function createPromo(
  variables: CreatePromoVariables,
): Promise<ApiResponse<OwnedPromo>> {
  const response = await api.post<ApiResponse<OwnedPromo>>(
    "/promos",
    variables,
  );

  return response.data;
}

export async function endPromo({
  promoId,
  ...body
}: EndPromoVariables): Promise<ApiResponse<OwnedPromo>> {
  const response = await api.post<ApiResponse<OwnedPromo>>(
    `/promos/${promoId}/end`,
    body,
  );

  return response.data;
}
