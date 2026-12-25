import { api } from "@/lib/services/api/api";
import type {
  ApiListResponse,
  ApiResponse,
} from "@/lib/services/api/api.types";
import type { ServiceUnit } from "@/lib/services/api/shop/shop.api";

export type LineProgress = "received" | "in_progress" | "ready";
/** Collected once the customer has picked everything up. */
export type TicketStatus = LineProgress | "collected";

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

export type Payment = {
  actionId: string;
  amountIdr: number;
  staffName: string;
  recordedAt: string;
};

export type Collection = {
  actionId: string;
  staffName: string;
  collectedAt: string;
};

export type HoldKind = "lost_ticket" | "dispute";
export type HoldProof = "ticket_copy" | "phone_check";

export type HoldResolution = {
  actionId: string;
  note: string;
  /** Null for a dispute. */
  proof: HoldProof | null;
  staffName: string;
  resolvedAt: string;
};

/** Stops the handover of a ticket. Known by the action that opened it. */
export type Hold = {
  actionId: string;
  kind: HoldKind;
  reason: string;
  staffName: string;
  openedAt: string;
  /** Null while the hold is open. */
  resolution: HoldResolution | null;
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
  status: TicketStatus;
  readyAt: string | null;
  lines: TicketLine[];
  /** Newest first. */
  changes: LineChange[];
  /** Null until the customer has paid in full. */
  payment: Payment | null;
  /** Null until the customer has picked everything up. */
  collection: Collection | null;
  /** Newest first. */
  holds: Hold[];
};

export const TICKET_LISTS = [
  "unfinished",
  "overdue",
  "awaiting-collection",
] as const;

export type TicketList = (typeof TICKET_LISTS)[number];

export type ListedTicket = Pick<
  Ticket,
  | "id"
  | "reference"
  | "customerName"
  | "intakeAt"
  | "promisedAt"
  | "timeZone"
  | "status"
  | "readyAt"
> & {
  collectedAt: string | null;
  /** The laundry must not be handed over until the owner has settled it. */
  isOnHold: boolean;
  /** Judged by the server's clock when it answered. */
  isOverdue: boolean;
  unfinishedServices: string[];
};

export type FoundTicket = ListedTicket & Pick<Ticket, "customerPhone">;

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

/** What staff ask for. The IDs are added when it is sent. */
export type LineChangeRequest = Omit<
  ChangeLineProgressVariables,
  "ticketId" | "actionId" | "membershipId"
>;

export type RecordPaymentVariables = {
  ticketId: string;
  actionId: string;
  /** Who the page was opened by. The backend refuses anyone else. */
  membershipId: string;
  /** What staff confirmed they received. */
  amountIdr: number;
};

export type ConfirmCollectionVariables = Omit<
  RecordPaymentVariables,
  "amountIdr"
>;

export type OpenHoldVariables = ConfirmCollectionVariables & {
  kind: HoldKind;
  reason: string;
};

export type ResolveHoldVariables = ConfirmCollectionVariables & {
  /** The action that opened the hold. */
  holdId: string;
  note: string;
  /** Required for a lost ticket, and only allowed there. */
  proof?: HoldProof;
};

/** `isRepeat` is true if an earlier request with this action ID counted. */
export type ConfirmedCollection = Ticket & { isRepeat: boolean };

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

export async function recordPayment({
  ticketId,
  ...body
}: RecordPaymentVariables): Promise<ApiResponse<Ticket>> {
  const response = await api.post<ApiResponse<Ticket>>(
    `/tickets/${ticketId}/payment`,
    body,
  );

  return response.data;
}

export async function confirmCollection({
  ticketId,
  ...body
}: ConfirmCollectionVariables): Promise<ApiResponse<ConfirmedCollection>> {
  const response = await api.post<ApiResponse<ConfirmedCollection>>(
    `/tickets/${ticketId}/collection`,
    body,
  );

  return response.data;
}

export async function openHold({
  ticketId,
  ...body
}: OpenHoldVariables): Promise<ApiResponse<Ticket>> {
  const response = await api.post<ApiResponse<Ticket>>(
    `/tickets/${ticketId}/holds`,
    body,
  );

  return response.data;
}

export async function resolveHold({
  ticketId,
  holdId,
  ...body
}: ResolveHoldVariables): Promise<ApiResponse<Ticket>> {
  const response = await api.post<ApiResponse<Ticket>>(
    `/tickets/${ticketId}/holds/${holdId}/resolution`,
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

/** The backend refuses these for anyone but the person who opened the page. */
type OpenedBy = { membershipId: string };

export type TicketListVariables = OpenedBy & { list: TicketList };
export type TicketSearchVariables = OpenedBy & { query: string };

export async function getTicketList(
  variables: TicketListVariables,
  offset: number,
): Promise<ApiListResponse<ListedTicket>> {
  const response = await api.get<ApiListResponse<ListedTicket>>("/tickets", {
    params: { ...variables, offset },
  });

  return response.data;
}

/** Sent in the body, so that names and numbers never appear in an address. */
export async function searchTickets(
  variables: TicketSearchVariables,
): Promise<ApiListResponse<FoundTicket>> {
  const response = await api.post<ApiListResponse<FoundTicket>>(
    "/tickets/search",
    variables,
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
