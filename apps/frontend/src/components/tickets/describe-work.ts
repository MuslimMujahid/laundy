import { t } from "@/lib/i18n";
import type { ListedTicket } from "@/lib/services/api/tickets/tickets.api";
import {
  describeShopDay,
  formatShopClock,
  shopDaysFromNow,
} from "@/lib/utils/shop-time";

/** What needs someone's attention before the usual next step. */
export function describeWarnings({
  isUnchecked,
  isOnHold,
  needsCall,
}: Pick<ListedTicket, "isUnchecked" | "isOnHold"> &
  Partial<Pick<ListedTicket, "needsCall">>): string[] {
  return [
    ...(isUnchecked ? [t("Not checked")] : []),
    ...(isOnHold ? [t("On hold")] : []),
    ...(needsCall ? [t("Call the customer")] : []),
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
      return withTime(t("Cancelled"), cancelledAt);
    case "collected":
      return withTime(t("Collected"), collectedAt);
    case "out_for_delivery":
      return t("On its way");
    case "ready":
      return withTime(readyAt ? t("Ready since") : t("Ready"), readyAt);
    case "received":
      return t("Not started");
    case "in_progress":
      return t("Left: {services}", { services: unfinishedServices.join(", ") });
  }
}

/** A past moment, as short as it can be: only the time, if it was today. */
function describeMoment(at: string, timeZone: string, now: number): string {
  const time = formatShopClock(at, timeZone);

  if (shopDaysFromNow(at, timeZone, now) === 0) {
    return time;
  }

  return `${describeShopDay(at, timeZone, now, { inSentence: true })}, ${time}`;
}
