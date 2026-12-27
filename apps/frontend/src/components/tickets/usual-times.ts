import {
  describeShopDay,
  shopDateFromNow,
  shopTimeToInstant,
  toClockText,
} from "@/lib/utils/shop-time";

/**
 * The times that staff can promise with one press. To change them, change this
 * list: `inDays` counts from today, and `time` is on the shop's clock.
 */
const PROMISE_TIMES = [
  { inDays: 0, time: "20:00" },
  { inDays: 1, time: "12:00" },
  { inDays: 1, time: "17:00" },
  { inDays: 2, time: "17:00" },
];

/** The same for a delivery, counted from the day the laundry is finished. */
const DELIVERY_TIMES = [
  { inDays: 0, time: "17:00" },
  { inDays: 0, time: "20:00" },
  { inDays: 1, time: "10:00" },
  { inDays: 1, time: "17:00" },
];

export type UsualTime = {
  /** On the shop's clock, such as "2026-12-27T17:00". */
  value: string;
  label: string;
};

/** For example "Tomorrow 17:00", or "tomorrow 17:00" inside a sentence. */
export function describeUsualTime(
  value: string,
  timeZone: string,
  now: number,
  { inSentence = false }: { inSentence?: boolean } = {},
): string {
  const instant = shopTimeToInstant(value, timeZone)?.getTime() ?? now;
  const day = describeShopDay(instant, timeZone, now, { inSentence });

  return `${day} ${toClockText(value.slice("2026-12-27T".length))}`;
}

/** The times that can still be promised, the earliest first. */
export const getPromiseTimes = (timeZone: string, now: number): UsualTime[] =>
  listTimes(PROMISE_TIMES, timeZone, now, now);

/**
 * The times at which a finished order can be brought, the earliest first.
 * `finishedAt` is in milliseconds, or null while nothing is promised.
 */
export function getDeliveryTimes(
  timeZone: string,
  now: number,
  finishedAt: number | null,
): UsualTime[] {
  const from = Math.max(now, finishedAt ?? now);

  return listTimes(DELIVERY_TIMES, timeZone, now, from);
}

/** Counts the days from `from`, and leaves out what comes before it. */
function listTimes(
  times: typeof PROMISE_TIMES,
  timeZone: string,
  now: number,
  from: number,
): UsualTime[] {
  return times.flatMap(({ inDays, time }) => {
    const value = `${shopDateFromNow(inDays, timeZone, from)}T${time}`;
    const instant = shopTimeToInstant(value, timeZone)?.getTime() ?? 0;

    return instant > now && instant >= from
      ? [{ value, label: describeUsualTime(value, timeZone, now) }]
      : [];
  });
}

/** Reads a typed time such as "9:30" or "0930". Null if it isn't one. */
export function parseClockTime(text: string): string | null {
  const match = /^(\d{1,2})[:.]?(\d{2})$/.exec(text.trim());

  if (!match) {
    return null;
  }

  const [, hours = "", minutes = ""] = match;

  return Number(hours) < 24 && Number(minutes) < 60
    ? `${hours.padStart(2, "0")}:${minutes}`
    : null;
}
