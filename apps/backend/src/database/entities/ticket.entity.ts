import type {
  Action as PrismaAction,
  Collection as PrismaCollection,
  Hold as PrismaHold,
  LineChange as PrismaLineChange,
  Payment as PrismaPayment,
  Ticket as PrismaTicket,
  TicketLine as PrismaTicketLine,
} from '../../generated/prisma/client';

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
export type Payment = Pick<PrismaPayment, 'actionId' | 'amountIdr'> & {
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

export type Ticket = Pick<
  PrismaTicket,
  | 'id'
  | 'reference'
  | 'customerName'
  | 'customerPhone'
  | 'intakeAt'
  | 'promisedAt'
  | 'timeZone'
  | 'totalIdr'
  | 'readyAt'
> & {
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

/** A ticket as lists and search results need it. */
export type TicketSummary = Pick<
  PrismaTicket,
  | 'id'
  | 'reference'
  | 'customerName'
  | 'customerPhone'
  | 'intakeAt'
  | 'promisedAt'
  | 'timeZone'
  | 'readyAt'
  | 'collectedAt'
  | 'openHoldCount'
> & { lines: Pick<TicketLine, 'label' | 'progress'>[] };

export type TicketAction = Pick<
  PrismaAction,
  'actionId' | 'kind' | 'fingerprint'
> & { ticket: Ticket };
