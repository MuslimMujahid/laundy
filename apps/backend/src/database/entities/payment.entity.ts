import type { Payment as PrismaPayment } from '../../generated/prisma/client';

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

/** The payments of one day at the shop. */
export type PaymentDay = {
  /** On the shop's calendar, such as "2026-12-26". */
  day: string;
  today: string;
  /** Newest first. */
  payments: DailyPayment[];
};
