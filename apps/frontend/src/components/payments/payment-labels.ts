import type { PaymentMethod } from "@/lib/services/api/tickets/tickets.api";

export const METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Cash",
  transfer: "Transfer",
  qris: "QRIS",
};

export const UNKNOWN_METHOD = "Method not recorded";

const HOW_PAID: Record<PaymentMethod, string> = {
  cash: " in cash",
  transfer: " by transfer",
  qris: " by QRIS",
};

/** For the middle of a sentence. Nothing if nobody recorded the method. */
export const describeMethod = (method: PaymentMethod | null) =>
  method === null ? "" : HOW_PAID[method];
