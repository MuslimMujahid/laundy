import { api } from "@/lib/services/api/api";
import type {
  ApiListResponse,
  ApiResponse,
} from "@/lib/services/api/api.types";
import type { DeliveryFee } from "@/lib/services/api/delivery/delivery.api";
import type { Promo } from "@/lib/services/api/promos/promos.api";
import type { Recovery, ServiceUnit } from "@/lib/services/api/shop/shop.api";

export type LineProgress = "received" | "in_progress" | "ready";
/**
 * How far the services are, until it leaves. Collected also means delivered.
 */
export type TicketStatus =
  LineProgress | "out_for_delivery" | "collected" | "cancelled";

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

export const PAYMENT_METHODS = ["cash", "transfer", "qris"] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** How the customer paid, and what shows it. Cash needs nothing else. */
export type PaymentEvidence =
  | { method: "cash" }
  | {
      method: Exclude<PaymentMethod, "cash">;
      /** A JPEG in Base64. */
      photo: string;
    }
  | { method: Exclude<PaymentMethod, "cash">; missingPhotoReason: string };

export type Payment = {
  actionId: string;
  amountIdr: number;
  /** Null if staff were never asked for it. */
  method: PaymentMethod | null;
  hasPhoto: boolean;
  missingPhotoReason: string | null;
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

/** What a correction can change, apart from the quantities. */
export type TicketValues = {
  customerName: string;
  customerPhone: string | null;
  promisedAt: string;
  /** What the customer pays, so after the discount. */
  totalIdr: number;
  discountIdr: number;
};

type LineValues = Pick<TicketLine, "quantity" | "amountIdr">;

/** What the owner put right, with the values from before. */
export type Correction = {
  actionId: string;
  /** The ticket's revision after this correction. */
  revision: number;
  reason: string;
  before: TicketValues;
  after: TicketValues;
  /** Only the services whose quantity changed. */
  lines: { lineId: string; before: LineValues; after: LineValues }[];
  staffName: string;
  correctedAt: string;
};

/** A shop can't send a QRIS payment back the way it came. */
export const REFUND_METHODS = ["cash", "transfer"] as const;

export type RefundMethod = (typeof REFUND_METHODS)[number];

export type Cancellation = {
  actionId: string;
  reason: string;
  /** How the whole payment was given back. Null if there was none. */
  refundMethod: RefundMethod | null;
  staffName: string;
  cancelledAt: string;
};

/** What became of a ticket since the backup that it came back from. */
export type TicketCheckResult = "as_recorded" | "paid" | "handed_over";

export type TicketCheck = Recovery & {
  /** Also that of a payment and a collection that the check recorded. */
  actionId: string;
  result: TicketCheckResult;
  staffName: string;
  checkedAt: string;
};

/** A WhatsApp message to the customer. */
export type TicketMessage = {
  kind: "received" | "ready" | "on_the_way" | "paid";
  /** Digits with the country code. */
  phone: string;
} & (
  | { state: "sent"; sentAt: string }
  | { state: "waiting" }
  | { state: "failed"; reason: "not_on_whatsapp" | "refused" | "too_late" }
);

/**
 * The promo that staff chose at intake, with its terms from then. The amount is
 * 0 after a correction that makes the order too small for it.
 */
export type Discount = { amountIdr: number; promo: Promo };

/** Where an order goes, and when. The phone number is the customer's. */
export type Delivery = {
  address: string;
  /** How to find it. */
  note: string | null;
  deliverAt: string;
};

export type DeliveryTerms = {
  /** Null if the customer collects the order. */
  delivery: Delivery | null;
  fee: DeliveryFee | null;
  totalIdr: number;
};

/** What staff changed about a delivery after intake. */
export type DeliveryChange = {
  actionId: string;
  /** The ticket's revision after this change. */
  revision: number;
  before: DeliveryTerms;
  after: DeliveryTerms;
  /** How staff knew that a new address is the customer's. */
  checkedBy: "phone_call" | "ticket_shown" | null;
  /** The number that staff added to an order without one. */
  addedPhone: string | null;
  staffName: string;
  changedAt: string;
};

export type TripResult = "delivered" | "brought_back";

/** How a trip ended. */
export type TripOutcome = {
  actionId: string;
  result: TripResult;
  /** Null if it was brought back, or if only a check found out about it. */
  receivedBy: string | null;
  /** Why it was brought back, or else null. */
  returnReason: string | null;
  staffName: string;
  endedAt: string;
};

/** One departure. Known by the action that recorded it. */
export type DeliveryTrip = {
  actionId: string;
  courierName: string;
  staffName: string;
  departedAt: string;
  /** Null while it is out. */
  outcome: TripOutcome | null;
};

export type Ticket = {
  id: string;
  reference: string;
  customerName: string;
  customerPhone: string | null;
  intakeAt: string;
  promisedAt: string;
  timeZone: string;
  /** What the customer pays: the services minus the discount plus the fee. */
  totalIdr: number;
  discount: Discount | null;
  /** Null if the customer collects the order. */
  delivery: Delivery | null;
  /** A paid order keeps it, also if the customer collects it after all. */
  fee: DeliveryFee | null;
  /** The request that it was fetched for. Null if it was brought to the shop. */
  pickup: { reference: string } | null;
  /** Newest first. */
  deliveryChanges: DeliveryChange[];
  /** Newest first. */
  trips: DeliveryTrip[];
  status: TicketStatus;
  /** Goes up with every correction, and every change to the delivery. */
  revision: number;
  readyAt: string | null;
  /** Since when it is on its way. Null while it isn't. */
  outAt: string | null;
  lines: TicketLine[];
  /** Newest first. */
  changes: LineChange[];
  /** Null until the customer has paid in full. */
  payment: Payment | null;
  /** Null until the customer has picked everything up. */
  collection: Collection | null;
  /** Newest first. */
  holds: Hold[];
  /** Newest first. */
  corrections: Correction[];
  /** Null unless the order was called off. */
  cancellation: Cancellation | null;
  /** Set until an owner has checked what became of it since the backup. */
  recovery: Recovery | null;
  /** Newest first. */
  checks: TicketCheck[];
  /** Oldest first. Leaves out what won't be sent any more. */
  messages: TicketMessage[];
};

export const TICKET_LISTS = [
  "unfinished",
  "overdue",
  "awaiting-collection",
  "deliveries",
  "unchecked",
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
  | "totalIdr"
> & {
  isPaid: boolean;
  /** Null if the customer collects it. */
  deliverAt: string | null;
  collectedAt: string | null;
  cancelledAt: string | null;
  /** The laundry must not be handed over until the owner has settled it. */
  isOnHold: boolean;
  /** Nothing may happen with it until an owner has checked it. */
  isUnchecked: boolean;
  /** Judged by the server's clock when it answered. */
  isOverdue: boolean;
  /** Whether the customer should have had it by now. Judged the same way. */
  isLateForDelivery: boolean;
  /** The customer expects a message that it is ready, but got none. */
  needsCall: boolean;
  unfinishedServices: string[];
};

export type FoundTicket = ListedTicket & Pick<Ticket, "customerPhone">;

export type TicketAction = {
  actionId: string;
  kind: string;
  ticket: Ticket;
};

/** What staff filled in. */
export type DeliveryInput = Pick<Delivery, "address" | "deliverAt"> & {
  note?: string;
  feeId: string;
};

export type CreateTicketVariables = {
  actionId: string;
  /** Who the page was opened by. The backend refuses anyone else. */
  membershipId: string;
  rateListVersion: number;
  customerName: string;
  customerPhone?: string;
  /** The customer agreed to WhatsApp messages about this order. */
  whatsappUpdates: boolean;
  promisedAt: string;
  lines: { serviceId: string; quantity: number }[];
  promoId?: string;
  /** Left out if the customer collects the order. */
  delivery?: DeliveryInput;
  /** Only for laundry that was fetched. The fee of a delivery is for both. */
  pickup?: { pickupId: string; feeId?: string };
  /** Left out if the customer pays on collection. */
  payment?: { amountIdr: number } & PaymentEvidence;
};

/** A photo can take a while on a slow connection. */
const withTimeFor = (evidence: PaymentEvidence | undefined) =>
  evidence && "photo" in evidence ? { timeout: 60_000 } : undefined;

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

export type ConfirmCollectionVariables = {
  ticketId: string;
  actionId: string;
  /** Who the page was opened by. The backend refuses anyone else. */
  membershipId: string;
};

export type RecordPaymentVariables = ConfirmCollectionVariables & {
  /** What staff confirmed they received. */
  amountIdr: number;
  evidence: PaymentEvidence;
};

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

export type CheckTicketVariables = ConfirmCollectionVariables & {
  result: TicketCheckResult;
};

export type CancelTicketVariables = ConfirmCollectionVariables & {
  /** The revision that staff saw. The backend refuses an older one. */
  expectedRevision: number;
  reason: string;
  /** How the money was given back. Only for a ticket that was paid. */
  refundMethod?: RefundMethod;
};

/** Every value as it should be, whether it changes or not. */
export type CorrectTicketVariables = Omit<
  CancelTicketVariables,
  "refundMethod"
> &
  Pick<CreateTicketVariables, "customerName" | "customerPhone"> & {
    promisedAt: string;
    /** Every service of the ticket, once. */
    lines: { lineId: string; quantity: number }[];
  };

export type ChangeDeliveryVariables = ConfirmCollectionVariables & {
  /** The revision that staff saw. The backend refuses an older one. */
  expectedRevision: number;
  /** Null if the customer collects the order. */
  delivery: DeliveryInput | null;
  /** For laundry that was fetched, if the customer now collects it. */
  pickupFeeId?: string;
  /** Only for a ticket without a phone number. */
  customerPhone?: string;
  /** Staff made sure that a new address comes from the customer. */
  isConfirmed?: boolean;
};

export type DepartVariables = ConfirmCollectionVariables & {
  expectedRevision: number;
} & ({ courierId: string } | { courierName: string });

export type EndTripVariables = ConfirmCollectionVariables & {
  /** The action that recorded the departure. */
  tripId: string;
} & (
    | { result: "delivered"; receivedBy: string }
    | { result: "brought_back"; reason: string }
  );

/** `isRepeat` is true if an earlier request with this action ID counted. */
export type ConfirmedCollection = Ticket & { isRepeat: boolean };

export async function createTicket(
  variables: CreateTicketVariables,
): Promise<ApiResponse<Ticket>> {
  const response = await api.post<ApiResponse<Ticket>>(
    "/tickets",
    variables,
    withTimeFor(variables.payment),
  );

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
  evidence,
  ...body
}: RecordPaymentVariables): Promise<ApiResponse<Ticket>> {
  const response = await api.post<ApiResponse<Ticket>>(
    `/tickets/${ticketId}/payment`,
    { ...body, ...evidence },
    withTimeFor(evidence),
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

export async function changeDelivery({
  ticketId,
  ...body
}: ChangeDeliveryVariables): Promise<ApiResponse<Ticket>> {
  const response = await api.post<ApiResponse<Ticket>>(
    `/tickets/${ticketId}/delivery`,
    body,
  );

  return response.data;
}

export async function depart({
  ticketId,
  ...body
}: DepartVariables): Promise<ApiResponse<ConfirmedCollection>> {
  const response = await api.post<ApiResponse<ConfirmedCollection>>(
    `/tickets/${ticketId}/trips`,
    body,
  );

  return response.data;
}

export async function endTrip({
  ticketId,
  tripId,
  ...body
}: EndTripVariables): Promise<ApiResponse<Ticket>> {
  const response = await api.post<ApiResponse<Ticket>>(
    `/tickets/${ticketId}/trips/${tripId}/result`,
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

export async function correctTicket({
  ticketId,
  ...body
}: CorrectTicketVariables): Promise<ApiResponse<Ticket>> {
  const response = await api.post<ApiResponse<Ticket>>(
    `/tickets/${ticketId}/correction`,
    body,
  );

  return response.data;
}

export async function cancelTicket({
  ticketId,
  ...body
}: CancelTicketVariables): Promise<ApiResponse<Ticket>> {
  const response = await api.post<ApiResponse<Ticket>>(
    `/tickets/${ticketId}/cancellation`,
    body,
  );

  return response.data;
}

export async function checkTicket({
  ticketId,
  ...body
}: CheckTicketVariables): Promise<ApiResponse<Ticket>> {
  const response = await api.post<ApiResponse<Ticket>>(
    `/tickets/${ticketId}/check`,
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

/** How many tickets each list has, all counted at the same moment. */
export type TicketCounts = Record<TicketList, number>;

export async function getTicketCounts(
  variables: OpenedBy,
): Promise<ApiResponse<TicketCounts>> {
  const response = await api.get<ApiResponse<TicketCounts>>("/tickets/counts", {
    params: variables,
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
