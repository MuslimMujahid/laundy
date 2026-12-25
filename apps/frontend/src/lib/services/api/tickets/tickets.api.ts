import { api } from "@/lib/services/api/api";
import type { ApiResponse } from "@/lib/services/api/api.types";
import type { ServiceUnit } from "@/lib/services/api/shop/shop.api";

export type TicketLine = {
  id: string;
  serviceId: string;
  label: string;
  unit: ServiceUnit;
  /** Hundredths of a kilogram, or whole pieces. */
  quantity: number;
  unitPriceIdr: number;
  amountIdr: number;
};

export type Ticket = {
  id: string;
  reference: string;
  customerName: string;
  customerPhone: string | null;
  intakeAt: string;
  promisedAt: string;
  timeZone: string;
  totalIdr: number;
  lines: TicketLine[];
};

export type TicketAction = {
  actionId: string;
  kind: string;
  ticket: Ticket;
};

export type CreateTicketVariables = {
  actionId: string;
  rateListVersion: number;
  customerName: string;
  customerPhone?: string;
  promisedAt: string;
  lines: { serviceId: string; quantity: number }[];
};

export async function createTicket(
  variables: CreateTicketVariables,
): Promise<ApiResponse<Ticket>> {
  const response = await api.post<ApiResponse<Ticket>>("/tickets", variables);

  return response.data;
}

export async function getTicketByReference(
  reference: string,
): Promise<ApiResponse<Ticket>> {
  const response = await api.get<ApiResponse<Ticket>>(
    `/tickets/by-reference/${encodeURIComponent(reference)}`,
  );

  return response.data;
}

export async function getAction(
  actionId: string,
): Promise<ApiResponse<TicketAction>> {
  const response = await api.get<ApiResponse<TicketAction>>(
    `/actions/${actionId}`,
  );

  return response.data;
}
