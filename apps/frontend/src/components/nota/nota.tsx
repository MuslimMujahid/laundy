import type { ReactNode } from "react";
import type {
  PaymentMethod,
  Ticket,
} from "@/lib/services/api/tickets/tickets.api";
import {
  formatNotaQuantity,
  formatNotaRupiah,
  formatNotaTime,
} from "@/lib/utils/nota-format";

const METHODS: Record<PaymentMethod, string> = {
  cash: "Tunai",
  transfer: "Transfer",
  qris: "QRIS",
};

type NotaProps = {
  ticket: Ticket;
  shopName: string;
  /** When the server last confirmed the ticket, in milliseconds. */
  confirmedAt: number;
};

/**
 * What a customer takes home, in their language. Someone else may find it, so
 * it has no phone number. Receipt printers only have black, and paper of 58 mm
 * leaves 48 mm to print on. On wide paper everything is larger.
 */
export function Nota({
  ticket: {
    reference,
    customerName,
    intakeAt,
    promisedAt,
    timeZone,
    lines,
    totalIdr,
    payment,
    collection,
  },
  shopName,
  confirmedAt,
}: NotaProps) {
  const time = (instant: string | number) => formatNotaTime(instant, timeZone);

  return (
    <article
      lang="id"
      aria-label={`Nota ${reference}`}
      className="@container w-[80mm] max-w-full bg-white text-black shadow-lg print:w-full print:shadow-none"
    >
      <div className="mx-auto flex max-w-[170mm] flex-col gap-[3mm] p-[5mm] text-[9.5pt] leading-snug @[100mm]:gap-[6mm] @[100mm]:p-[15mm] @[100mm]:text-[13pt]">
        <header className="text-center">
          <p className="text-[1.35em] leading-tight font-bold break-words">
            {shopName}
          </p>
          <p>Nota laundry</p>
        </header>

        <p className="border-y border-dashed border-black py-[2mm] text-center text-[2.2em] leading-none font-bold break-words">
          {reference}
        </p>

        <dl className="flex flex-col gap-[0.5mm]">
          <Row term="Nama">{customerName}</Row>
          <Row term="Diterima">{time(intakeAt)}</Row>
          <Row term="Selesai">{time(promisedAt)}</Row>
          {collection ? (
            <Row term="Diambil">{time(collection.collectedAt)}</Row>
          ) : null}
        </dl>

        <ul
          aria-label="Layanan"
          className="flex flex-col gap-[2mm] border-t border-dashed border-black pt-[3mm]"
        >
          {lines.map(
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

        <p className="flex flex-wrap items-baseline justify-between gap-x-[2mm] border-t border-black pt-[2mm] text-[1.35em] font-bold">
          <span>Total</span>
          <span className="ml-auto tabular-nums">
            {formatNotaRupiah(totalIdr)}
          </span>
        </p>

        <div className="break-inside-avoid border-2 border-black p-[2mm] text-center">
          <p className="text-[1.35em] font-bold">
            {payment ? "LUNAS" : "BELUM DIBAYAR"}
          </p>
          <p>
            {payment
              ? [
                  payment.method && METHODS[payment.method],
                  time(payment.recordedAt),
                ]
                  .filter(Boolean)
                  .join(", ")
              : `per ${time(confirmedAt)}`}
          </p>
        </div>

        <footer className="text-center">
          {collection ? null : (
            <p>Mohon bawa nota ini saat mengambil cucian.</p>
          )}
          <p>Terima kasih!</p>
        </footer>
      </div>
    </article>
  );
}

function Row({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex gap-[1.5mm]">
      <dt className="w-[4em] shrink-0">{term}</dt>
      <dd className="min-w-0 flex-1 font-semibold break-words">{children}</dd>
    </div>
  );
}
