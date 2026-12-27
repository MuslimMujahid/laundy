import { TagHole } from "@/components/brand/tag-hole";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import { hasLongNumber } from "./long-number";
import { cn } from "@/lib/utils/cn";
import {
  describeDayAndTime,
  describeShopDay,
  formatShopClock,
  formatShopDate,
} from "@/lib/utils/shop-time";

type BagTagProps = {
  ticket: Pick<
    Ticket,
    "reference" | "customerName" | "customerPhone" | "promisedAt" | "timeZone"
  >;
  now: number;
};

/** What is written on the bag, at the top of an open ticket. */
export function BagTag({ ticket, now }: BagTagProps) {
  const { reference, customerName, customerPhone, promisedAt, timeZone } =
    ticket;

  return (
    <div className="@container">
      <div className="tag-shape relative flex min-h-38 flex-col justify-center py-4 pr-4 pl-17 @3xl:min-h-37 @3xl:flex-row @3xl:items-center @3xl:justify-start @3xl:gap-6 @3xl:pr-6 @3xl:pl-19 @3xl:[--tag-cut:2.25rem]">
        <TagHole className="top-1/2 left-6.5 -translate-y-1/2" />
        <h1
          className={cn(
            "leading-tight font-bold tracking-[-0.04em] whitespace-nowrap",
            hasLongNumber(reference)
              ? "text-[length:min(var(--text-4xl),15cqw)] @3xl:text-[length:min(var(--text-5xl),7cqw)]"
              : "text-[length:min(var(--text-4xl),18cqw)] @3xl:text-[length:min(var(--text-5xl),8.5cqw)]",
          )}
        >
          <span className="sr-only">Ticket</span> {reference}
        </h1>
        <div className="mt-1 min-w-0 @3xl:mt-0 @3xl:flex-1 @3xl:border-l-2 @3xl:border-tag-line @3xl:py-4 @3xl:pl-6">
          <p className="text-lg font-bold break-words @3xl:text-2xl">
            {customerName}
          </p>
          {customerPhone ? (
            <p className="@3xl:mt-1 @3xl:text-lg">{customerPhone}</p>
          ) : null}
        </div>
        <p className="@3xl:hidden">
          Promised for {describeDayAndTime(promisedAt, timeZone, now)}
        </p>
        <p className="hidden shrink-0 @3xl:block">
          <span className="block text-sm">Promised for</span>{" "}
          <span className="my-1 block text-xl font-bold">
            {describeShopDay(promisedAt, timeZone, now)},{" "}
            {formatShopClock(promisedAt, timeZone)}
          </span>
          <span className="block text-sm">
            {formatShopDate(promisedAt, timeZone)}
          </span>
        </p>
      </div>
    </div>
  );
}
