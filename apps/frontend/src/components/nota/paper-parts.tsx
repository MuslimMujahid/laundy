import type { ReactNode } from "react";
import {
  listAdjustments,
  type Adjustment,
} from "@/components/tickets/priced-order";
import type { Discount, Ticket } from "@/lib/services/api/tickets/tickets.api";
import { formatNotaQuantity, formatNotaRupiah } from "@/lib/utils/nota-format";

type PaperProps = { label: string; children: ReactNode };

/**
 * Receipt printers only have black, and paper of 58 mm leaves 48 mm to print
 * on. On wide paper everything is larger.
 */
export function Paper({ label, children }: PaperProps) {
  return (
    <article
      lang="id"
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

const ADJUSTMENT_NAMES: Record<Adjustment["kind"], string> = {
  discount: "Diskon",
  delivery: "Antar",
  pickup: "Jemput",
  both: "Antar jemput",
};

export function PaperPrices({ order }: { order: PricedOrder }) {
  return (
    <>
      <ul
        aria-label="Layanan"
        className="flex flex-col gap-[2mm] border-t border-dashed border-black pt-[3mm]"
      >
        {order.lines.map(
          ({ id, label, quantity, unit, unitPriceIdr, amountIdr }) => (
            <li key={id} className="break-inside-avoid">
              <p className="font-semibold break-words">{label}</p>
              <p className="flex flex-wrap justify-between gap-x-[2mm]">
                <span>
                  {formatNotaQuantity(quantity, unit)} ×{" "}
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
            {ADJUSTMENT_NAMES[kind]} {name}
          </span>
          <span className="ml-auto tabular-nums">
            {formatNotaRupiah(amountIdr)}
          </span>
        </p>
      ))}

      <p className="flex flex-wrap items-baseline justify-between gap-x-[2mm] border-t border-black pt-[2mm] text-[1.35em] font-bold">
        <span>Total</span>
        <span className="ml-auto tabular-nums">
          {formatNotaRupiah(order.totalIdr)}
        </span>
      </p>
    </>
  );
}
