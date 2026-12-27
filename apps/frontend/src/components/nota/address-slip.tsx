import type { ReactNode } from "react";
import { hasLongNumber } from "@/components/tickets/long-number";
import { cn } from "@/lib/utils/cn";
import { formatPickupTime } from "@/lib/utils/nota-format";
import { Paper } from "./paper-parts";

type AddressSlipProps = {
  /** What the trip is for, such as "Delivery slip". */
  title: string;
  shopName: string;
  reference: string;
  customerName: string;
  customerPhone: string | null;
  address: string;
  note: string | null;
  /** Before the time, such as "Delivery". */
  timeLabel: string;
  at: string;
  timeZone: string;
  /** What must not be forgotten, in a frame at the end. */
  children: ReactNode;
};

/**
 * Goes along with whoever visits the customer. The only kind of paper with the
 * phone number and the address, so it says nothing about what is in the bag or
 * what it costs.
 */
export function AddressSlip({
  title,
  shopName,
  reference,
  customerName,
  customerPhone,
  address,
  note,
  timeLabel,
  at,
  timeZone,
  children,
}: AddressSlipProps) {
  return (
    <Paper label={`${title} ${reference}`}>
      <header className="text-center">
        <p className="font-bold break-words">{shopName}</p>
        <p>{title}</p>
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
          {address}
        </p>
        {note ? <p className="mt-[1mm] break-words">{note}</p> : null}
      </div>

      <p className="border-t border-dashed border-black pt-[3mm]">
        {timeLabel}{" "}
        <span className="block text-[1.35em] leading-tight font-bold">
          {formatPickupTime(at, timeZone)}
        </span>
      </p>

      {children ? (
        <p className="break-inside-avoid border-2 border-black p-[2mm] text-center font-bold">
          {children}
        </p>
      ) : null}
    </Paper>
  );
}
