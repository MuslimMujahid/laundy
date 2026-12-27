import { api } from "@/lib/services/api/api";
import type { ApiResponse } from "@/lib/services/api/api.types";
import type {
  Payment,
  PaymentMethod,
  RefundMethod,
} from "@/lib/services/api/tickets/tickets.api";

export type PaymentTotal = { count: number; amountIdr: number };

export type MethodTotal = PaymentTotal & {
  /** Null for payments of which nobody recorded the method. */
  method: PaymentMethod | null;
};

export type StaffTotal = PaymentTotal & {
  membershipId: string;
  staffName: string;
  methods: MethodTotal[];
  /** What this person gave back. */
  refundMethods: MethodTotal[];
};

/** Money that went back when a paid ticket was cancelled. */
export type DailyRefund = {
  actionId: string;
  reference: string;
  amountIdr: number;
  method: RefundMethod;
  /** Null outside the shop, because it may name the customer. */
  reason: string | null;
  membershipId: string;
  staffName: string;
  refundedAt: string;
};

/** Without the customer, who stays at the shop. */
export type DailyPayment = Payment & {
  reference: string;
  membershipId: string;
  /** Whether an owner recorded it while checking a ticket after a backup. */
  isFromCheck: boolean;
};

export type DailyPayments = {
  takenAt: string;
  /** Days on the shop's calendar, such as "2026-12-28". */
  day: string;
  today: string;
  total: PaymentTotal;
  /** Only the methods that were used. */
  methods: MethodTotal[];
  staff: StaffTotal[];
  /** What was given back that day, whenever it had been paid. */
  refundTotal: PaymentTotal;
  refundMethods: MethodTotal[];
  /** Newest first. */
  refunds: DailyRefund[];
  /** Newest first. */
  payments: DailyPayment[];
};

export type DailyPaymentsVariables = {
  membershipId: string;
  /** Today at the shop if it is left out. */
  day?: string;
};

export async function getDailyPayments(
  params: DailyPaymentsVariables,
): Promise<ApiResponse<DailyPayments>> {
  const response = await api.get<ApiResponse<DailyPayments>>(
    "/payments/daily",
    { params },
  );

  return response.data;
}

export type PaymentPhotoVariables = { actionId: string; membershipId: string };

export async function getPaymentPhoto({
  actionId,
  membershipId,
}: PaymentPhotoVariables): Promise<ApiResponse<{ jpeg: string }>> {
  const response = await api.get<ApiResponse<{ jpeg: string }>>(
    `/payments/${actionId}/photo`,
    { params: { membershipId }, timeout: 60_000 },
  );

  return response.data;
}
