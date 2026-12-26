import type { PaymentDay, PhotoRecord, ShopScope } from '../entities';

export type PaymentDayQuery = {
  now: Date;
  timeZone: string;
  /** Such as "2026-12-26". Without it, the day at the shop at `now`. */
  day?: string;
};

export interface IPaymentRepository {
  /** From midnight to midnight on the shop's clock. */
  findDay(scope: ShopScope, query: PaymentDayQuery): Promise<PaymentDay>;

  /** Null without such a payment, or without a photo of it. */
  findPhoto(scope: ShopScope, actionId: string): Promise<PhotoRecord | null>;
}

export const PAYMENT_REPOSITORY = Symbol('IPaymentRepository');
