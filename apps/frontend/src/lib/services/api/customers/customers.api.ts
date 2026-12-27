import { api } from "@/lib/services/api/api";
import type { Delivery } from "@/lib/services/api/tickets/tickets.api";
import type { ApiResponse } from "@/lib/services/api/api.types";

/** Someone who has been here before, as written on their last ticket. */
export type Customer = {
  name: string;
  /** Null if they gave none. */
  phone: string | null;
  /** What they said about WhatsApp messages. */
  whatsappUpdates: boolean;
  /** Where their last order that was fetched or brought came from or went. */
  delivery: Pick<Delivery, "address" | "note"> | null;
  lastOrderAt: string;
};

export type CustomerSearchVariables = { membershipId: string; query: string };

/** Sent in the body, so that names and numbers never appear in an address. */
export async function searchCustomers(
  variables: CustomerSearchVariables,
): Promise<ApiResponse<Customer[]>> {
  const response = await api.post<ApiResponse<Customer[]>>(
    "/customers/search",
    variables,
  );

  return response.data;
}
