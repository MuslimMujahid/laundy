import { api } from "@/lib/services/api/api";
import type { ApiResponse } from "@/lib/services/api/api.types";

/** What staff agreed with the customer. */
export type PickupTerms = {
  customerName: string;
  customerPhone: string;
  address: string;
  /** How to find it. */
  note: string | null;
  pickupAt: string;
};

export type PickupState = "requested" | "at_shop" | "ordered" | "cancelled";

export type PickupChange = {
  actionId: string;
  kind: "requested" | "changed" | "arrived" | "cancelled";
  /** The terms after it. Null if it gave none. */
  terms: PickupTerms | null;
  /** Why it was cancelled. */
  reason: string | null;
  staffName: string;
  changedAt: string;
};

/** Laundry to fetch from a customer, before anyone could weigh it. */
export type Pickup = PickupTerms & {
  id: string;
  /** What is written on the bag, such as J-0001. */
  reference: string;
  state: PickupState;
  /** Goes up with every change. */
  revision: number;
  /** Null while it is open. */
  endedAt: string | null;
  /** The order that it became. */
  ticketReference: string | null;
  /** Newest first. */
  changes: PickupChange[];
};

type PickupAction = {
  actionId: string;
  /** Who the page was opened by. The backend refuses anyone else. */
  membershipId: string;
};

export type RequestPickupVariables = PickupAction &
  Omit<PickupTerms, "note"> & { note?: string };

type OpenPickupAction = PickupAction & {
  pickupId: string;
  /** The revision that staff saw. The backend refuses an older one. */
  expectedRevision: number;
};

export type ChangePickupVariables = RequestPickupVariables & OpenPickupAction;
export type ReceivePickupVariables = OpenPickupAction;
export type CancelPickupVariables = OpenPickupAction & { reason: string };

export async function getPickups(
  membershipId: string,
): Promise<ApiResponse<Pickup[]>> {
  const response = await api.get<ApiResponse<Pickup[]>>("/pickups", {
    params: { membershipId },
  });

  return response.data;
}

export async function getPickup(
  pickupId: string,
  membershipId: string,
): Promise<ApiResponse<Pickup>> {
  const response = await api.get<ApiResponse<Pickup>>(`/pickups/${pickupId}`, {
    params: { membershipId },
  });

  return response.data;
}

export async function requestPickup(
  variables: RequestPickupVariables,
): Promise<ApiResponse<Pickup>> {
  const response = await api.post<ApiResponse<Pickup>>("/pickups", variables);

  return response.data;
}

export async function changePickup({
  pickupId,
  ...body
}: ChangePickupVariables): Promise<ApiResponse<Pickup>> {
  const response = await api.post<ApiResponse<Pickup>>(
    `/pickups/${pickupId}/changes`,
    body,
  );

  return response.data;
}

export async function receivePickup({
  pickupId,
  ...body
}: ReceivePickupVariables): Promise<ApiResponse<Pickup>> {
  const response = await api.post<ApiResponse<Pickup>>(
    `/pickups/${pickupId}/arrival`,
    body,
  );

  return response.data;
}

export async function cancelPickup({
  pickupId,
  ...body
}: CancelPickupVariables): Promise<ApiResponse<Pickup>> {
  const response = await api.post<ApiResponse<Pickup>>(
    `/pickups/${pickupId}/cancellation`,
    body,
  );

  return response.data;
}
