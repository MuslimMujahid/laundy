import { t } from "@/lib/i18n";
import type { DailyRefund } from "@/lib/services/api/payments/payments.api";
import { formatRupiah } from "@/lib/utils/pricing";
import { formatShopClock } from "@/lib/utils/shop-time";
import { METHOD_LABELS } from "./payment-labels";
import { TicketNumber } from "./ticket-number";

type RefundListProps = {
  refunds: DailyRefund[];
  timeZone: string;
  isAtShop: boolean;
};

/**
 * Every cancelled order whose money went back, newest first. Staff can cancel
 * without the owner, so the owner has to see it.
 */
export function RefundList({ refunds, timeZone, isAtShop }: RefundListProps) {
  return (
    <section aria-labelledby="refund-list" className="soft-card">
      <h2
        id="refund-list"
        className="border-b px-4 py-4 text-lg font-semibold sm:px-6"
      >
        {t("Given back for cancelled orders")}
      </h2>
      <ul className="divide-y">
        {refunds.map(
          ({
            actionId,
            reference,
            amountIdr,
            method,
            reason,
            staffName,
            refundedAt,
          }) => (
            <li
              key={actionId}
              className="flex justify-between gap-4 px-4 py-3 sm:px-6"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="break-words">
                  <span className="tabular-nums">
                    {formatShopClock(refundedAt, timeZone)}
                  </span>{" "}
                  <TicketNumber reference={reference} isLink={isAtShop} />{" "}
                  <span className="text-muted-foreground">{staffName}</span>
                </p>
                {reason === null ? null : (
                  <p className="break-words">
                    {t("Reason: {reason}", { reason })}
                  </p>
                )}
              </div>
              <p className="shrink-0 text-right">
                <span className="font-semibold tabular-nums">
                  {formatRupiah(amountIdr)}
                </span>{" "}
                <span className="block text-muted-foreground">
                  {METHOD_LABELS[method]()}
                </span>
              </p>
            </li>
          ),
        )}
      </ul>
    </section>
  );
}
