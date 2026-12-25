import type {
  Action as PrismaAction,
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
};

/** A ticket as lists and search results need it. */
export type TicketSummary = Pick<
  Ticket,
  | 'id'
  | 'reference'
  | 'customerName'
  | 'customerPhone'
  | 'intakeAt'
  | 'promisedAt'
  | 'timeZone'
  | 'readyAt'
> & { lines: Pick<TicketLine, 'label' | 'progress'>[] };

export type TicketAction = Pick<
  PrismaAction,
  'actionId' | 'kind' | 'fingerprint'
> & { ticket: Ticket };
