import { hasLongNumber } from "@/components/tickets/long-number";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import { cn } from "@/lib/utils/cn";
import { formatPickupTime } from "@/lib/utils/nota-format";
import { Paper } from "./paper-parts";

type CourierSlipProps = {
  ticket: Pick<
    Ticket,
    | "reference"
    | "customerName"
    | "customerPhone"
    | "timeZone"
    | "delivery"
    | "payment"
  >;
  shopName: string;
};

/**
 * Goes along with whoever brings the laundry. The only paper with the phone
 * number and the address, so it says nothing about what is in the bag or what
 * it cost. Nobody has to ask for money at the door.
 */
export function CourierSlip({ ticket, shopName }: CourierSlipProps) {
  const { reference, customerName, customerPhone, timeZone, delivery } = ticket;

  // Staff may have changed it to collection just before printing.
  if (!delivery) {
    return null;
  }

  return (
    <Paper label={`Pengantaran ${reference}`}>
      <header className="text-center">
        <p className="font-bold break-words">{shopName}</p>
        <p>Pengantaran</p>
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

      <div className="border-t border-dashed border-black pt-[3mm]">
        <p className="text-[1.6em] leading-tight font-bold break-words">
          {customerName}
        </p>
        {customerPhone ? (
          <p className="text-[1.35em] font-semibold break-words">
            {customerPhone}
          </p>
        ) : null}
      </div>

      <div className="border-t border-dashed border-black pt-[3mm]">
        <p className="text-[1.35em] leading-snug font-semibold break-words">
          {delivery.address}
        </p>
        {delivery.note ? (
          <p className="mt-[1mm] break-words">{delivery.note}</p>
        ) : null}
      </div>

      <p className="border-t border-dashed border-black pt-[3mm]">
        Diantar{" "}
        <span className="block text-[1.35em] leading-tight font-bold">
          {formatPickupTime(delivery.deliverAt, timeZone)}
        </span>
      </p>

      {ticket.payment ? (
        <p className="break-inside-avoid border-2 border-black p-[2mm] text-center font-bold">
          Sudah lunas di toko. Jangan menagih.
        </p>
      ) : null}
    </Paper>
  );
}
