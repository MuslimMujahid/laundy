import { Inject, Injectable } from '@nestjs/common';
import type {
  PaymentDay,
  PaymentMethod,
  ShopAccess,
} from '../../../database/entities';
import {
  PAYMENT_REPOSITORY,
  type IPaymentRepository,
} from '../../../database/interfaces';

type Total = { count: number; amountIdr: number };

/** Null is for payments of which nobody recorded the method. */
type MethodTotal = Total & { method: PaymentMethod | null };

type StaffTotal = Total & {
  membershipId: string;
  staffName: string;
  methods: MethodTotal[];
  /** What this person gave back. */
  refundMethods: MethodTotal[];
};

type Amount = { amountIdr: number; method: PaymentMethod | null };

const METHODS = [
  'cash',
  'transfer',
  'qris',
  null,
] satisfies MethodTotal['method'][];

function addUp(amounts: Amount[]): Total {
  return {
    count: amounts.length,
    amountIdr: amounts.reduce((sum, { amountIdr }) => sum + amountIdr, 0),
  };
}

/** Only the methods that were used. */
const byMethod = (amounts: Amount[]): MethodTotal[] =>
  METHODS.map((method) => ({
    method,
    ...addUp(amounts.filter((amount) => amount.method === method)),
  })).filter(({ count }) => count > 0);

/** Two people can have the same name, so they are told apart by their ID. */
function byStaff({
  payments,
  refunds,
}: Pick<PaymentDay, 'payments' | 'refunds'>): StaffTotal[] {
  const names = new Map(
    [...payments, ...refunds].map(({ membershipId, staffName }) => [
      membershipId,
      staffName,
    ]),
  );

  return [...names]
    .map(([membershipId, staffName]) => {
      const isOwn = (record: { membershipId: string }) =>
        record.membershipId === membershipId;

      const own = payments.filter(isOwn);

      return {
        membershipId,
        staffName,
        ...addUp(own),
        methods: byMethod(own),
        refundMethods: byMethod(refunds.filter(isOwn)),
      };
    })
    .sort(
      (a, b) =>
        a.staffName.localeCompare(b.staffName) ||
        a.membershipId.localeCompare(b.membershipId),
    );
}

@Injectable()
export class SummarizeDayService {
  constructor(
    @Inject(PAYMENT_REPOSITORY)
    private readonly paymentRepository: IPaymentRepository,
  ) {}

  /**
   * What was paid and given back on one day at the shop, to compare with the
   * cash drawer and the bank account. Has no customer names or phone numbers.
   */
  async summarize(access: ShopAccess, day?: string, now = new Date()) {
    const { payments, refunds, ...days } = await this.paymentRepository.findDay(
      access,
      { now, timeZone: access.timeZone, day },
    );

    return {
      takenAt: now,
      ...days,
      total: addUp(payments),
      methods: byMethod(payments),
      refundTotal: addUp(refunds),
      refundMethods: byMethod(refunds),
      staff: byStaff({ payments, refunds }),
      payments: payments.map((payment) => ({
        ...payment,
        // People may have written a customer's name, which stays at the shop.
        missingPhotoReason: access.computer ? payment.missingPhotoReason : null,
      })),
      refunds: refunds.map((refund) => ({
        ...refund,
        reason: access.computer ? refund.reason : null,
      })),
    };
  }
}
