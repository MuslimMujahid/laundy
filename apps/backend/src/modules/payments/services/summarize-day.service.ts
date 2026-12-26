import { Inject, Injectable } from '@nestjs/common';
import type {
  DailyPayment,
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
};

const METHODS = [
  'cash',
  'transfer',
  'qris',
  null,
] satisfies MethodTotal['method'][];

function addUp(payments: DailyPayment[]): Total {
  return {
    count: payments.length,
    amountIdr: payments.reduce((sum, { amountIdr }) => sum + amountIdr, 0),
  };
}

/** Only the methods that were used. */
const byMethod = (payments: DailyPayment[]): MethodTotal[] =>
  METHODS.map((method) => ({
    method,
    ...addUp(payments.filter((payment) => payment.method === method)),
  })).filter(({ count }) => count > 0);

/** Two people can have the same name, so they are told apart by their ID. */
function byStaff(payments: DailyPayment[]): StaffTotal[] {
  const names = new Map(
    payments.map(({ membershipId, staffName }) => [membershipId, staffName]),
  );

  return [...names]
    .map(([membershipId, staffName]) => {
      const own = payments.filter(
        (payment) => payment.membershipId === membershipId,
      );

      return {
        membershipId,
        staffName,
        ...addUp(own),
        methods: byMethod(own),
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
   * What was paid on one day at the shop, to compare with the cash drawer and
   * the bank account. Has no customer names or phone numbers.
   */
  async summarize(access: ShopAccess, day?: string, now = new Date()) {
    const { payments, ...days } = await this.paymentRepository.findDay(access, {
      now,
      timeZone: access.timeZone,
      day,
    });

    return {
      takenAt: now,
      ...days,
      total: addUp(payments),
      methods: byMethod(payments),
      staff: byStaff(payments),
      payments: payments.map((payment) => ({
        ...payment,
        // People may have written a customer's name, which stays at the shop.
        missingPhotoReason: access.computer ? payment.missingPhotoReason : null,
      })),
    };
  }
}
