import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import { hasLongNumber } from "@/components/tickets/long-number";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils/cn";
import { formatNotaRupiah, formatPickupTime } from "@/lib/utils/nota-format";
import { Paper, PaperPrices, type PricedOrder } from "./paper-parts";

export type BagTicket = PricedOrder &
  Pick<Ticket, "reference" | "customerName" | "promisedAt" | "timeZone"> & {
    payment: object | null;
    delivery: Pick<NonNullable<Ticket["delivery"]>, "deliverAt"> | null;
  };

/**
 * Goes on the bag. Staff find the bag by its number from a distance, and see
 * whether to ask for money. It has no phone number or address, because the bag
 * stands where other customers can read it.
 */
export function BagPaper({ ticket }: { ticket: BagTicket }) {
  const {
    reference,
    customerName,
    promisedAt,
    timeZone,
    payment,
    delivery,
    totalIdr,
  } = ticket;

  return (
    <Paper label={t("For the laundry bag {reference}", { reference })}>
      <header className="text-center">
        <p className="font-bold">{t("FOR THE LAUNDRY BAG")}</p>
        <p
          className={cn(
            "mt-[2mm] leading-none font-bold tracking-tight whitespace-nowrap",
            hasLongNumber(reference)
              ? "text-[length:min(15cqw,28mm)]"
              : "text-[length:min(19cqw,36mm)]",
          )}
        >
          {reference}
        </p>
      </header>

      <div className="border-t border-dashed border-black pt-[3mm] text-center">
        <p className="text-[1.6em] leading-tight font-bold break-words">
          {customerName}
        </p>
        <p className="mt-[1mm]">
          {t("Ready by")}{" "}
          <span className="block text-[1.35em] leading-tight font-bold">
            {formatPickupTime(promisedAt, timeZone)}
          </span>
        </p>
      </div>

      {delivery ? (
        <div className="break-inside-avoid border-2 border-black p-[2mm] text-center">
          <p className="text-[1.6em] leading-tight font-bold">{t("DELIVER")}</p>
          <p className="text-[1.35em] leading-tight font-bold">
            {formatPickupTime(delivery.deliverAt, timeZone)}
          </p>
        </div>
      ) : null}

      <PaperPrices order={ticket} />

      <div
        className={cn(
          "break-inside-avoid border-2 border-black p-[2mm] text-center",
          // Browsers leave out backgrounds unless a page insists on them.
          !payment && "bg-black text-white [print-color-adjust:exact]",
        )}
      >
        <p className="text-[1.6em] leading-tight font-bold">
          {payment ? t("PAID") : t("NOT PAID")}
        </p>
        {payment ? null : (
          <p>{t("Ask for {amount}", { amount: formatNotaRupiah(totalIdr) })}</p>
        )}
      </div>
    </Paper>
  );
}
