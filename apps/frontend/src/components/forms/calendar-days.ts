import { getLanguage, t } from "@/lib/i18n";
import { formatDate } from "@/lib/utils/shop-time";

export type CalendarDay = {
  /** Such as "2026-12-28". */
  date: string;
  dayOfMonth: number;
  /** Such as "December 2026". */
  month: string;
  /** Such as "Monday 28 December 2026". */
  name: string;
};

const DAY_MS = 24 * 60 * 60_000;

const format = (date: Date, options: Intl.DateTimeFormatOptions) =>
  formatDate(date, { ...options, timeZone: "UTC" });

/** Days in a row, from the one that is `offset` days after `start`. */
export function toDays(
  start: string,
  count: number,
  offset = 0,
): CalendarDay[] {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.parse(start) + (offset + index) * DAY_MS);

    return {
      date: date.toISOString().slice(0, "2026-12-28".length),
      dayOfMonth: date.getUTCDate(),
      month: format(date, { month: "long", year: "numeric" }),
      name: format(date, {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    };
  });
}

/** The Monday on or before a day. */
export function getMonday(day: string): string {
  const daysSinceMonday = (new Date(day).getUTCDay() + 6) % 7;

  return toDays(day, 1, -daysSinceMonday)[0]?.date ?? day;
}

/** The months of these days, such as "December 2026 and January 2027". */
export function toMonths(days: CalendarDay[]): string {
  return [...new Set(days.map(({ month }) => month))].join(` ${t("and")} `);
}

/** Above the days, from Monday. Two letters in English, three in Indonesian. */
export const toWeekdays = (): string[] =>
  getLanguage() === "id"
    ? ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]
    : ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
