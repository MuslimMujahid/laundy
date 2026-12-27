import type { ReactNode } from "react";
import type {
  PaymentMethod,
  Ticket,
} from "@/lib/services/api/tickets/tickets.api";
import type { ShopTexts } from "@/lib/services/api/shop-details/shop-details.api";
import { formatNotaTime } from "@/lib/utils/nota-format";
import { Paper, PaperPrices, type PricedOrder } from "./paper-parts";

const METHODS: Record<PaymentMethod, string> = {
  cash: "Tunai",
  transfer: "Transfer",
  qris: "QRIS",
};

/** The part of a ticket that is on a nota. */
export type NotaTicket = PricedOrder &
  Pick<
    Ticket,
    "reference" | "customerName" | "intakeAt" | "promisedAt" | "timeZone"
  > & {
    payment: Pick<
      NonNullable<Ticket["payment"]>,
      "method" | "recordedAt"
    > | null;
    collection: Pick<NonNullable<Ticket["collection"]>, "collectedAt"> | null;
    delivery: Pick<NonNullable<Ticket["delivery"]>, "deliverAt"> | null;
  };

type NotaProps = {
  ticket: NotaTicket;
  shopName: string;
  texts: ShopTexts;
  /** When the server last confirmed the ticket, in milliseconds. */
  confirmedAt: number;
};

/**
 * What a customer takes home and brings back, in their language. Someone else
 * may find it, so it doesn't have their phone number or address.
 */
export function Nota({
  ticket,
  shopName,
  texts: { address, phone, terms },
  confirmedAt,
}: NotaProps) {
  const { reference, timeZone, payment, collection, delivery } = ticket;
  const time = (instant: string | number) => formatNotaTime(instant, timeZone);

  return (
    <Paper label={`Nota ${reference}`}>
      <header className="text-center">
        <p className="text-[1.35em] leading-tight font-bold break-words">
          {shopName}
        </p>
        {address ? (
          <p className="mt-[1mm] break-words whitespace-pre-line">{address}</p>
        ) : null}
        {phone ? <p className="break-words">Telp. {phone}</p> : null}
        <p>Nota laundry</p>
      </header>

      <p className="border-y border-dashed border-black py-[2mm] text-center text-[2.2em] leading-none font-bold break-words">
        {reference}
      </p>

      <dl className="flex flex-col gap-[0.5mm]">
        <Row term="Nama">{ticket.customerName}</Row>
        <Row term="Diterima">{time(ticket.intakeAt)}</Row>
        <Row term="Selesai">{time(ticket.promisedAt)}</Row>
        {delivery && !collection ? (
          <Row term="Diantar">{time(delivery.deliverAt)}</Row>
        ) : null}
        {collection ? (
          <Row term={delivery ? "Diantar" : "Diambil"}>
            {time(collection.collectedAt)}
          </Row>
        ) : null}
      </dl>

      <PaperPrices order={ticket} />

      <div className="break-inside-avoid border-2 border-black p-[2mm] text-center">
        <p className="text-[1.35em] font-bold">
          {payment ? "LUNAS" : "BELUM LUNAS"}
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

      {terms ? (
        <div className="border-t border-dashed border-black pt-[2mm] text-[0.9em]">
          <p className="font-bold">Ketentuan</p>
          <p className="break-words whitespace-pre-line">{terms}</p>
        </div>
      ) : null}

      <footer className="text-center">
        {collection || delivery ? null : (
          <p>Mohon bawa nota ini saat mengambil cucian.</p>
        )}
        {delivery && !collection ? <p>Cucian akan kami antar.</p> : null}
        <p>Terima kasih!</p>
      </footer>
    </Paper>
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
