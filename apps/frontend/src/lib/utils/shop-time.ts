import { getLanguage, t } from "@/lib/i18n";

/** How far the time zone's clock is ahead of UTC at this instant. */
function getOffsetMs(instantMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(instantMs);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);

  const clockMs = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );

  return clockMs - Math.floor(instantMs / 1000) * 1000;
}

/**
 * Reads the value of a `datetime-local` input as the shop's clock, whatever
 * time zone the computer uses. Returns null when the value is incomplete or
 * the shop's clock skips that time.
 */
export function shopTimeToInstant(
  localTime: string,
  timeZone: string,
): Date | null {
  const clockMs = Date.parse(`${localTime}Z`);

  if (Number.isNaN(clockMs)) {
    return null;
  }

  // The second pass corrects the offset when the clock changed in between.
  const firstGuess = clockMs - getOffsetMs(clockMs, timeZone);
  const instantMs = clockMs - getOffsetMs(firstGuess, timeZone);

  return instantMs + getOffsetMs(instantMs, timeZone) === clockMs
    ? new Date(instantMs)
    : null;
}

/** The shop's clock at this instant, for a `datetime-local` input. */
export function instantToShopTime(instant: string, timeZone: string): string {
  const instantMs = Date.parse(instant);
  const clock = new Date(instantMs + getOffsetMs(instantMs, timeZone));

  return clock.toISOString().slice(0, "2026-12-28T14:00".length);
}

const LOCALES = { en: "en-GB", id: "id-ID" };

/** Such as "Monday 28 December", or "Senin, 28 Desember" in Indonesian. */
export function formatDate(
  date: Date,
  options: Intl.DateTimeFormatOptions,
): string {
  const language = getLanguage();
  const text = date.toLocaleDateString(LOCALES[language], options);

  return language === "en" ? text.replace(",", "") : text;
}

/** For example "28 December 2026, 14:00". */
export function formatShopTime(
  instant: string | number,
  timeZone: string,
): string {
  const date = new Date(instant);
  const day = formatDate(date, { timeZone, dateStyle: "long" });

  return `${day}, ${formatShopClock(instant, timeZone)}`;
}

const DAY_MS = 24 * 60 * 60_000;

/** The number of the day on the shop's calendar, counted from 1970. */
function getShopDay(instantMs: number, timeZone: string): number {
  return Math.floor((instantMs + getOffsetMs(instantMs, timeZone)) / DAY_MS);
}

/** How many days on the shop's calendar an instant is from now. */
export function shopDaysFromNow(
  instant: string | number,
  timeZone: string,
  now: number,
): number {
  return (
    getShopDay(new Date(instant).getTime(), timeZone) -
    getShopDay(now, timeZone)
  );
}

/** A day on the shop's calendar for a date input, such as "2026-12-28". */
export function shopDateFromNow(
  days: number,
  timeZone: string,
  now: number,
): string {
  return new Date((getShopDay(now, timeZone) + days) * DAY_MS)
    .toISOString()
    .slice(0, "2026-12-28".length);
}

function getShopYear(instant: string | number, timeZone: string): string {
  return new Date(instant).toLocaleDateString("en-GB", {
    timeZone,
    year: "numeric",
  });
}

/** For example "14:00", or "14.00" in Indonesian. */
export function formatShopClock(
  instant: string | number,
  timeZone: string,
): string {
  return new Date(instant).toLocaleTimeString(LOCALES[getLanguage()], {
    timeZone,
    timeStyle: "short",
  });
}

/** The same for a time such as "14:00" that isn't part of an instant. */
export const toClockText = (time: string): string =>
  getLanguage() === "id" ? time.replace(":", ".") : time;

/** For example "Monday 28 December", or with the year "Monday 28 December 2026". */
export function formatShopDate(
  instant: string | number,
  timeZone: string,
  { withYear = false }: { withYear?: boolean } = {},
): string {
  return formatDate(new Date(instant), {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: withYear ? "numeric" : undefined,
  });
}

/**
 * The day as people at the counter say it: "Today", "Tomorrow", or a weekday
 * in the coming week. Any other day is a date, with its year if that differs.
 */
export function describeShopDay(
  instant: string | number,
  timeZone: string,
  now: number,
  { inSentence = false }: { inSentence?: boolean } = {},
): string {
  const days = shopDaysFromNow(instant, timeZone, now);

  if (days === 0) {
    return inSentence ? t("today") : t("Today");
  }

  if (days === 1) {
    return inSentence ? t("tomorrow") : t("Tomorrow");
  }

  if (days === -1) {
    return inSentence ? t("yesterday") : t("Yesterday");
  }

  const date = new Date(instant);

  if (days > 1 && days < 7) {
    return formatDate(date, { timeZone, weekday: "long" });
  }

  const isSameYear =
    getShopYear(instant, timeZone) === getShopYear(now, timeZone);

  return formatDate(date, {
    timeZone,
    day: "numeric",
    month: "long",
    year: isSameYear ? undefined : "numeric",
  });
}

/** A day and time inside a sentence, such as "tomorrow, 17:00". */
export function describeDayAndTime(
  instant: string | number,
  timeZone: string,
  now: number,
): string {
  const days = shopDaysFromNow(instant, timeZone, now);
  const time = formatShopClock(instant, timeZone);

  if (Math.abs(days) <= 1) {
    return `${describeShopDay(instant, timeZone, now, { inSentence: true })}, ${time}`;
  }

  return `${formatShopDate(instant, timeZone, {
    withYear: getShopYear(instant, timeZone) !== getShopYear(now, timeZone),
  })}, ${time}`;
}

/** When something happened: "at 14:00" today, or else the day and the time. */
export function describePast(
  instant: string | number,
  timeZone: string,
  now: number,
): string {
  const time = formatShopClock(instant, timeZone);

  return shopDaysFromNow(instant, timeZone, now) === 0
    ? t("at {time}", { time })
    : t("on {date}", { date: formatShopTime(instant, timeZone) });
}

/** Who did something and when, such as "Budi, today 11:48". */
export function describeStaffMoment(
  staffName: string,
  instant: string | number,
  timeZone: string,
  now: number,
): string {
  const days = shopDaysFromNow(instant, timeZone, now);

  const moment =
    days === 0 || days === -1
      ? `${describeShopDay(instant, timeZone, now, { inSentence: true })} ${formatShopClock(instant, timeZone)}`
      : formatShopTime(instant, timeZone);

  return `${staffName}, ${moment}`;
}

/** How late something is. "Late" if this device's clock can't tell. */
export function describeLateness(lateMs: number): string {
  const minutes = Math.floor(lateMs / 60_000);
  const hours = Math.floor(minutes / 60);

  if (!Number.isFinite(lateMs) || minutes < 1) {
    return t("Late");
  }

  if (hours < 1) {
    return t("{minutes} min late", { minutes });
  }

  if (hours < 24) {
    return minutes % 60 === 0
      ? t("{hours} h late", { hours })
      : t("{hours} h {minutes} min late", { hours, minutes: minutes % 60 });
  }

  const days = Math.floor(hours / 24);

  return days === 1 ? t("1 day late") : t("{days} days late", { days });
}

/** The place that a time zone is named after, such as "Jakarta". */
export function getZonePlace(timeZone: string): string {
  return timeZone.split("/").at(-1)?.replaceAll("_", " ") ?? timeZone;
}
