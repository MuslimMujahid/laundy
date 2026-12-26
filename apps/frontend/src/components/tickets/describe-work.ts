import type { ListedTicket } from "@/lib/services/api/tickets/tickets.api";
import { describeShopDay, formatShopClock } from "@/lib/utils/shop-time";

/** What needs someone's attention before the usual next step. */
export function describeWarnings({
  isUnchecked,
  isOnHold,
  needsCall,
}: Pick<ListedTicket, "isUnchecked" | "isOnHold"> &
  Partial<Pick<ListedTicket, "needsCall">>): string[] {
  return [
    ...(isUnchecked ? ["Not checked"] : []),
    ...(isOnHold ? ["On hold"] : []),
    ...(needsCall ? ["Call the customer"] : []),
  ];
}

type WorkOf = Pick<
  ListedTicket,
  "status" | "timeZone" | "readyAt" | "unfinishedServices"
> &
  Partial<Pick<ListedTicket, "collectedAt" | "cancelledAt">>;

/** How far a ticket is: what is left to do, or since when it is finished. */
export function describeWork(
  {
    status,
    timeZone,
    readyAt,
    collectedAt,
    cancelledAt,
    unfinishedServices,
  }: WorkOf,
  now: number,
): string {
  const withTime = (label: string, since: string | null | undefined) =>
    since ? `${label} ${describeMoment(since, timeZone, now)}` : label;

  switch (status) {
    case "cancelled":
      return withTime("Cancelled", cancelledAt);
    case "collected":
      return withTime("Collected", collectedAt);
    case "ready":
      return withTime(readyAt ? "Ready since" : "Ready", readyAt);
    case "received":
      return "Not started";
    case "in_progress":
      return `Left: ${unfinishedServices.join(", ")}`;
  }
}

/** A past moment, as short as it can be: only the time, if it was today. */
function describeMoment(at: string, timeZone: string, now: number): string {
  const day = describeShopDay(at, timeZone, now);
  const time = formatShopClock(at, timeZone);

  if (day === "Today") {
    return time;
  }

  return `${day === "Yesterday" ? "yesterday" : day}, ${time}`;
}
