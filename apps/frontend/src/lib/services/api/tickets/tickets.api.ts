import { api } from "@/lib/services/api/api";
import type { ApiResponse } from "@/lib/services/api/api.types";
import type { ServiceUnit } from "@/lib/services/api/shop/shop.api";

export type LineProgress = "received" | "in_progress" | "ready";
export type LineChangeKind = "start" | "finish" | "reopen";

export type TicketLine = {
  id: string;
  serviceId: string;
  label: string;
  unit: ServiceUnit;
  /** Hundredths of a kilogram, or whole pieces. */
  quantity: number;
  unitPriceIdr: number;
  amountIdr: number;
  progress: LineProgress;
  revision: number;
  completedAt: string | null;
};

export type LineChange = {
  actionId: string;
  lineId: string;
  kind: LineChangeKind;
  reason: string | null;
  staffName: string;
  changedAt: string;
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
  status: LineProgress;
  readyAt: string | null;
  lines: TicketLine[];
  /** Newest first. */
  changes: LineChange[];
};

export type TicketAction = {
  actionId: string;
  kind: string;
  ticket: Ticket;
};

export type CreateTicketVariables = {
  actionId: string;
  /** Who the page was opened by. The backend refuses anyone else. */
  membershipId: string;
  rateListVersion: number;
  customerName: string;
  customerPhone?: string;
  promisedAt: string;
  lines: { serviceId: string; quantity: number }[];
};

export type ChangeLineProgressVariables = {
  ticketId: string;
  lineId: string;
  actionId: string;
  /** Who the page was opened by. The backend refuses anyone else. */
  membershipId: string;
  change: LineChangeKind;
  expectedRevision: number;
  reason?: string;
};

export async function createTicket(
  variables: CreateTicketVariables,
): Promise<ApiResponse<Ticket>> {
  const response = await api.post<ApiResponse<Ticket>>("/tickets", variables);

  return response.data;
}

export async function changeLineProgress({
  ticketId,
  lineId,
  ...body
}: ChangeLineProgressVariables): Promise<ApiResponse<Ticket>> {
  const response = await api.post<ApiResponse<Ticket>>(
    `/tickets/${ticketId}/lines/${lineId}/progress`,
    body,
  );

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
