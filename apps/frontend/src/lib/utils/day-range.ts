import { formatDate } from "./shop-time";

/** Two days on the shop's calendar, such as "2026-12-28", both included. */
export type DayRange = { from: string; to: string };

/** The whole month that a day is in. */
export function monthOf(day: string): DayRange {
  const [year = 0, month = 1] = day.split("-").map(Number);
  const toDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

  return {
    from: toDay(Date.UTC(year, month - 1, 1)),
    to: toDay(Date.UTC(year, month, 0)),
  };
}

export const formatDay = (day: string, options: Intl.DateTimeFormatOptions) =>
  formatDate(new Date(day), { ...options, timeZone: "UTC" });

/** As short as it can be, such as "1–26 December" or "December 2026". */
export function describeRange(
  range: DayRange,
  { withYear = false }: { withYear?: boolean } = {},
): string {
  const { from, to } = range;
  const year = withYear ? ({ year: "numeric" } as const) : {};
  const month = monthOf(from);

  if (from === to) {
    return formatDay(from, {
      weekday: "long",
      day: "numeric",
      month: "long",
      ...year,
    });
  }

  if (from === month.from && to === month.to) {
    return formatDay(from, { month: "long", ...year });
  }

  const end = formatDay(to, { day: "numeric", month: "long", ...year });

  if (from.slice(0, 7) === to.slice(0, 7)) {
    return `${formatDay(from, { day: "numeric" })}–${end}`;
  }

  const isSameYear = from.slice(0, 4) === to.slice(0, 4);

  const start = formatDay(from, {
    day: "numeric",
    month: "long",
    ...(isSameYear ? {} : year),
  });

  return `${start} – ${end}`;
}
