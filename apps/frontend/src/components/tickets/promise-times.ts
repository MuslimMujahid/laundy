import {
  describeShopDay,
  shopDateFromNow,
  shopDaysFromNow,
  shopTimeToInstant,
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

export type PromiseTime = {
  /** On the shop's clock, such as "2026-12-27T17:00". */
  value: string;
  label: string;
};

/** For example "Tomorrow 17:00", or "tomorrow 17:00" inside a sentence. */
export function describePromiseTime(
  value: string,
  timeZone: string,
  now: number,
  { inSentence = false }: { inSentence?: boolean } = {},
): string {
  const instant = shopTimeToInstant(value, timeZone)?.getTime() ?? now;
  const day = describeShopDay(instant, timeZone, now);

  // The names of days and months keep their capital letter.
  const isRelative = Math.abs(shopDaysFromNow(instant, timeZone, now)) <= 1;

  return `${inSentence && isRelative ? day.toLowerCase() : day} ${value.slice("2026-12-27T".length)}`;
}

/** The times that can still be promised, the earliest first. */
export function getPromiseTimes(timeZone: string, now: number): PromiseTime[] {
  return PROMISE_TIMES.flatMap(({ inDays, time }) => {
    const value = `${shopDateFromNow(inDays, timeZone, now)}T${time}`;
    const instant = shopTimeToInstant(value, timeZone)?.getTime() ?? 0;

    return instant > now
      ? [{ value, label: describePromiseTime(value, timeZone, now) }]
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
