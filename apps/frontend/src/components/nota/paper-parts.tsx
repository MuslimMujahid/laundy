import type { ReactNode } from "react";
import {
  listAdjustments,
  type Adjustment,
} from "@/components/tickets/priced-order";
import { t } from "@/lib/i18n";
import type { Discount, Ticket } from "@/lib/services/api/tickets/tickets.api";
import { formatNotaRupiah } from "@/lib/utils/nota-format";
import { formatQuantity } from "@/lib/utils/pricing";

type PaperProps = { label: string; children: ReactNode };

/**
 * Receipt printers only have black, and paper of 58 mm leaves 48 mm to print
 * on. On wide paper everything is larger.
 */
export function Paper({ label, children }: PaperProps) {
  return (
    <article
      aria-label={label}
      className="@container w-full bg-white text-black not-last:break-after-page"
    >
      <div className="mx-auto flex max-w-[170mm] box-decoration-clone flex-col gap-[3mm] p-[5mm] text-[9.5pt] leading-snug @[100mm]:gap-[6mm] @[100mm]:p-[15mm] @[100mm]:text-[13pt]">
        {children}
      </div>
    </article>
  );
}

/** The part of a ticket that says what it costs. */
export type PricedOrder = Pick<Ticket, "totalIdr"> & {
  lines: Pick<
    Ticket["lines"][number],
    "id" | "label" | "unit" | "quantity" | "unitPriceIdr" | "amountIdr"
  >[];
  discount: {
    amountIdr: number;
    promo: Pick<Discount["promo"], "name">;
  } | null;
  fee: { name: string; amountIdr: number } | null;
  pickup: object | null;
  delivery: object | null;
};

const ADJUSTMENTS: Record<Adjustment["kind"], (name: string) => string> = {
  discount: (name) => t("Discount {name}", { name }),
  delivery: (name) => t("Delivery {name}", { name }),
  pickup: (name) => t("Pickup {name}", { name }),
  both: (name) => t("Pickup and delivery {name}", { name }),
};

export function PaperPrices({ order }: { order: PricedOrder }) {
  return (
    <>
      <ul
        aria-label={t("Services")}
        className="flex flex-col gap-[2mm] border-t border-dashed border-black pt-[3mm]"
      >
        {order.lines.map(
          ({ id, label, quantity, unit, unitPriceIdr, amountIdr }) => (
            <li key={id} className="break-inside-avoid">
              <p className="font-semibold break-words">{label}</p>
              <p className="flex flex-wrap justify-between gap-x-[2mm]">
                <span>
                  {formatQuantity(quantity, unit)} ×{" "}
                  {formatNotaRupiah(unitPriceIdr)}
                </span>
                <span className="ml-auto tabular-nums">
                  {formatNotaRupiah(amountIdr)}
                </span>
              </p>
            </li>
          ),
        )}
      </ul>

      {listAdjustments(order).map(({ kind, name, amountIdr }) => (
        <p
          key={kind}
          className="flex flex-wrap justify-between gap-x-[2mm] border-t border-dashed border-black pt-[2mm]"
        >
          <span className="min-w-0 font-semibold break-words">
            {ADJUSTMENTS[kind](name)}
          </span>
          <span className="ml-auto tabular-nums">
            {formatNotaRupiah(amountIdr)}
          </span>
        </p>
      ))}

      <p className="flex flex-wrap items-baseline justify-between gap-x-[2mm] border-t border-black pt-[2mm] text-[1.35em] font-bold">
        <span>{t("Total")}</span>
        <span className="ml-auto tabular-nums">
          {formatNotaRupiah(order.totalIdr)}
        </span>
      </p>
    </>
  );
}
