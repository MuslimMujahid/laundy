import type {
  Action as PrismaAction,
  Cancellation as PrismaCancellation,
  Collection as PrismaCollection,
  Correction as PrismaCorrection,
  Hold as PrismaHold,
  LineChange as PrismaLineChange,
  Payment as PrismaPayment,
  Ticket as PrismaTicket,
  TicketCheck as PrismaTicketCheck,
  TicketLine as PrismaTicketLine,
} from '../../generated/prisma/client';
import type {
  Delivery,
  DeliveryChange,
  DeliveryFee,
  DeliveryTrip,
} from './delivery.entity';
import type { Pickup } from './pickup.entity';
import type { TicketMessage } from './message.entity';
import type { Discount } from './promo.entity';
import type { Recovery } from './recovery.entity';

export type TicketLine = Pick<
  PrismaTicketLine,
  | 'id'
  | 'serviceId'
  | 'label'
  | 'unit'
  | 'quantity'
  | 'unitPriceIdr'
  | 'amountIdr'
  | 'progress'
  | 'revision'
  | 'completedAt'
>;

export type LineProgress = PrismaTicketLine['progress'];
export type LineChangeKind = PrismaLineChange['kind'];

/** One entry in a ticket's history. */
export type LineChange = Pick<
  PrismaLineChange,
  'actionId' | 'lineId' | 'kind' | 'reason'
> & { staffName: string; changedAt: Date };

/** The full payment of a ticket. */
export type Payment = Pick<
  PrismaPayment,
  'actionId' | 'amountIdr' | 'method' | 'missingPhotoReason'
> & {
  hasPhoto: boolean;
  staffName: string;
  recordedAt: Date;
};

/** The handover of a whole ticket to the customer. */
export type Collection = Pick<PrismaCollection, 'actionId'> & {
  staffName: string;
  collectedAt: Date;
};

export type HoldKind = PrismaHold['kind'];
export type HoldProof = NonNullable<PrismaHold['proof']>;

/** What the owner accepted before the laundry may leave again. */
export type HoldResolution = {
  actionId: string;
  note: string;
  /** Null for a dispute. */
  proof: HoldProof | null;
  staffName: string;
  resolvedAt: Date;
};

/** Stops the handover of a ticket. Known by the action that opened it. */
export type Hold = Pick<PrismaHold, 'actionId' | 'kind' | 'reason'> & {
  staffName: string;
  openedAt: Date;
  /** Null while the hold is open. */
  resolution: HoldResolution | null;
};

/** What a correction can change, apart from the quantities. */
export type TicketDetails = Pick<
  PrismaTicket,
  'customerName' | 'customerPhone' | 'promisedAt' | 'totalIdr' | 'discountIdr'
>;

/** A service whose quantity was corrected. */
export type LineCorrection = {
  lineId: string;
  before: Pick<TicketLine, 'quantity' | 'amountIdr'>;
  after: Pick<TicketLine, 'quantity' | 'amountIdr'>;
};

/** What the owner put right, with the values from before. */
export type Correction = Pick<
  PrismaCorrection,
  'actionId' | 'revision' | 'reason'
> & {
  before: TicketDetails;
  after: TicketDetails;
  /** Only the services whose quantity changed. */
  lines: LineCorrection[];
  staffName: string;
  correctedAt: Date;
};

/** Ends a ticket that won't be collected. */
export type Cancellation = Pick<
  PrismaCancellation,
  'actionId' | 'reason' | 'refundMethod'
> & {
  staffName: string;
  cancelledAt: Date;
};

/** What an owner found out about a ticket that came back from a backup. */
export type TicketCheck = Pick<PrismaTicketCheck, 'actionId' | 'result'> &
  Recovery & { staffName: string; checkedAt: Date };

export type TicketCheckResult = PrismaTicketCheck['result'];

export type Ticket = Pick<
  PrismaTicket,
  | 'id'
  | 'reference'
  | 'customerName'
  | 'customerPhone'
  | 'whatsappUpdates'
  | 'intakeAt'
  | 'promisedAt'
  | 'timeZone'
  | 'totalIdr'
  | 'readyAt'
  | 'outAt'
  | 'revision'
> & {
  lines: TicketLine[];
  /** Already off the total. Null if staff chose no promo. */
  discount: Discount | null;
  /** Null if the customer collects the order at the shop. */
  delivery: Delivery | null;
  /**
   * Already in the total. A paid order keeps it, also when the customer
   * collects it after all.
   */
  fee: DeliveryFee | null;
  /** The request that it was fetched for. Null if it was brought to the shop. */
  pickup: Pick<Pickup, 'reference'> | null;
  /** Newest first. */
  deliveryChanges: DeliveryChange[];
  /** Newest first. */
  trips: DeliveryTrip[];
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
  /** WhatsApp messages to the customer, sent or not. Oldest first. */
  messages: TicketMessage[];
};

/** Somebody who has been here before, as the last ticket has them. */
export type Customer = {
  name: string;
  /** Null if they gave none. */
  phone: string | null;
  /** What they said about WhatsApp messages. */
  whatsappUpdates: boolean;
  /** Where their last order that was fetched or delivered came from or went. */
  delivery: Pick<Delivery, 'address' | 'note'> | null;
  lastOrderAt: Date;
};

/** A ticket as lists and search results need it. */
export type TicketSummary = Pick<
  PrismaTicket,
  | 'id'
  | 'reference'
  | 'customerName'
  | 'customerPhone'
  | 'whatsappUpdates'
  | 'intakeAt'
  | 'promisedAt'
  | 'timeZone'
  | 'totalIdr'
  | 'readyAt'
  | 'collectedAt'
  | 'cancelledAt'
  | 'deliverAt'
  | 'outAt'
  | 'openHoldCount'
  | 'recoveryId'
> & {
  lines: Pick<TicketLine, 'label' | 'progress'>[];
  /** Null until the customer has paid in full. */
  payment: Pick<PrismaPayment, 'actionId'> | null;
  messages: TicketMessage[];
};

export type TicketAction = Pick<
  PrismaAction,
  'actionId' | 'kind' | 'fingerprint'
> & { ticket: Ticket };
