import type {
  Overview,
  OverviewList,
} from "@/lib/services/api/overview/overview.api";

/** Two refreshes that should have come by then didn't. */
const STALE_AFTER_MS = 120_000;

export type OverviewReading = Pick<
  Overview,
  "overdue" | "awaitingCollection" | "deliveries"
> & {
  isOld: boolean;
  /** Not due when the server looked, and still not due. */
  notDue: OverviewList;
  /** Not due when the server looked, but their time has passed since. */
  unverified: OverviewList;
};

/**
 * What a snapshot still says after some time. It can't say whether an order was
 * finished since, so an order whose time has passed is never called late here.
 */
export function readOverview(
  { takenAt, overdue, notDue, awaitingCollection, deliveries }: Overview,
  ageMs: number,
): OverviewReading {
  const now = Date.parse(takenAt) + ageMs;

  const firstNotDue = notDue.tickets.findIndex(
    ({ promisedAt }) => Date.parse(promisedAt) >= now,
  );

  return {
    isOld: ageMs >= STALE_AFTER_MS,
    overdue,
    ...splitNotDue(notDue, firstNotDue),
    awaitingCollection,
    deliveries,
  };
}

const NONE: OverviewList = { total: 0, tickets: [] };

/** The earliest promise comes first, so the list only has to be cut once. */
function splitNotDue(
  list: OverviewList,
  firstNotDue: number,
): Pick<OverviewReading, "notDue" | "unverified"> {
  if (firstNotDue === 0) {
    return { unverified: NONE, notDue: list };
  }

  // Of the tickets that weren't sent, nobody knows when they are due.
  if (firstNotDue === -1) {
    return { unverified: list, notDue: NONE };
  }

  return {
    unverified: {
      total: firstNotDue,
      tickets: list.tickets.slice(0, firstNotDue),
    },
    notDue: {
      total: list.total - firstNotDue,
      tickets: list.tickets.slice(firstNotDue),
    },
  };
}
