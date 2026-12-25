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

/** For example "28 December 2026, 14:00". */
export function formatShopTime(
  instant: string | number,
  timeZone: string,
): string {
  const date = new Date(instant);
  const day = date.toLocaleDateString("en-GB", { timeZone, dateStyle: "long" });

  const time = date.toLocaleTimeString("en-GB", {
    timeZone,
    timeStyle: "short",
  });

  return `${day}, ${time}`;
}
