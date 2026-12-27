import { t } from "@/lib/i18n";
import type { PaymentMethod } from "@/lib/services/api/tickets/tickets.api";

export const METHOD_LABELS: Record<PaymentMethod, () => string> = {
  cash: () => t("Cash"),
  transfer: () => t("Transfer"),
  qris: () => "QRIS",
};

/** The name of a method, also when nobody recorded it. */
export const nameMethod = (method: PaymentMethod | null) =>
  method === null ? t("Method not recorded") : METHOD_LABELS[method]();

const HOW_PAID: Record<PaymentMethod, () => string> = {
  cash: () => t("in cash"),
  transfer: () => t("by transfer"),
  qris: () => t("by QRIS"),
};

/** For the middle of a sentence. Nothing if nobody recorded the method. */
export const describeMethod = (method: PaymentMethod | null) =>
  method === null ? "" : ` ${HOW_PAID[method]()}`;
