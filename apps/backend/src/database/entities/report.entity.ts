import type { PaymentMethod } from './payment.entity';
import type { TicketLine } from './ticket.entity';

/** Two days on the shop's calendar, such as "2026-12-26", both included. */
export type DayRange = { from: string; to: string };

export type MoneyTotal = { count: number; amountIdr: number };

/** What was received and given back, wherever it was grouped by. */
export type MoneyFlow = { received: MoneyTotal; refunded: MoneyTotal };

export type OrderTotal = { count: number; valueIdr: number };

/** What was brought for one service. */
export type ServiceTotal = Pick<TicketLine, 'serviceId' | 'label' | 'unit'> & {
  /** Orders with this service. */
  count: number;
  /** Hundredths of a kilogram, or whole pieces. */
  quantity: number;
  amountIdr: number;
};

export type UnpaidTicket = {
  reference: string;
  totalIdr: number;
  intakeAt: Date;
  /** On the shop's calendar. 0 for one of today. */
  ageDays: number;
  isReady: boolean;
  /** After a restore, it may have been paid without anyone knowing. */
  isUnchecked: boolean;
};

export type LateTicket = {
  reference: string;
  promisedAt: Date;
  /** Null while it still isn't finished. */
  readyAt: Date | null;
};

export type ReportNoteKind = 'cancellation' | 'correction' | 'missing_photo';

/** Something that an owner may want to ask about. */
export type ReportNote = {
  actionId: string;
  kind: ReportNoteKind;
  reference: string;
  membershipId: string;
  staffName: string;
  notedAt: Date;
  /** Free text, which may name the customer. */
  reason: string;
  /**
   * What was given back, the total after a correction, or what was paid
   * without a photo. Null if nothing was given back.
   */
  amountIdr: number | null;
  /** The total before a correction. */
  beforeIdr: number | null;
};

export type StaffNotes = {
  membershipId: string;
  staffName: string;
  cancellations: number;
  refundedIdr: number;
  corrections: number;
  missingPhotos: number;
};

/** All of it from one moment. */
export type ShopReport = {
  money: MoneyFlow & {
    previous: MoneyFlow;
    methods: (MoneyFlow & { method: PaymentMethod | null })[];
    /** Only days with money, the earliest first. */
    days: (MoneyFlow & { day: string })[];
  };
  orders: OrderTotal & {
    previous: OrderTotal;
    /** Taken in during the period and cancelled since, so not in the value. */
    cancelled: OrderTotal;
    /** The highest amount first. */
    services: ServiceTotal[];
  };
  unpaid: {
    total: OrderTotal;
    /** Those of the total that the customer could collect. */
    ready: OrderTotal;
    /** By days since intake. */
    ages: { upTo7: OrderTotal; upTo30: OrderTotal; older: OrderTotal };
    /** Oldest first, and not all of them if there are very many. */
    tickets: UnpaidTicket[];
  };
  promises: {
    inTime: number;
    late: number;
    /** Neither ready nor due yet. */
    open: number;
    /** Nobody recorded when these were ready. */
    unknown: number;
    /** Orders whose promise was moved. */
    changed: number;
    /** Of the late ones that are ready. */
    averageLateMs: number | null;
    /** The latest ones first, and not all of them if there are very many. */
    tickets: LateTicket[];
  };
  notes: {
    count: number;
    staff: StaffNotes[];
    /** Newest first, and not all of them if there are very many. */
    items: ReportNote[];
  };
};
