import type {
  Cancellation as PrismaCancellation,
  Payment as PrismaPayment,
} from '../../generated/prisma/client';

export type PaymentMethod = NonNullable<PrismaPayment['method']>;

/** Where a photo is, and what it has to be. */
export type PhotoRecord = { key: string; hash: string };

/** A payment as the owner's summary needs it. */
export type DailyPayment = Pick<
  PrismaPayment,
  'actionId' | 'amountIdr' | 'method' | 'missingPhotoReason'
> & {
  reference: string;
  hasPhoto: boolean;
  /** Whether an owner's check recorded it after a restore. */
  isFromCheck: boolean;
  membershipId: string;
  staffName: string;
  recordedAt: Date;
};

/** Money that went back when a paid ticket was cancelled. */
export type DailyRefund = Pick<PrismaCancellation, 'actionId' | 'reason'> &
  Pick<PrismaPayment, 'amountIdr'> & {
    /** How it went back, which may not be how it came in. */
    method: PaymentMethod;
    reference: string;
    membershipId: string;
    staffName: string;
    refundedAt: Date;
  };

/** What was paid and given back on one day at the shop. */
export type PaymentDay = {
  /** On the shop's calendar, such as "2026-12-26". */
  day: string;
  today: string;
  /** Newest first. */
  payments: DailyPayment[];
  /** Newest first. */
  refunds: DailyRefund[];
};
