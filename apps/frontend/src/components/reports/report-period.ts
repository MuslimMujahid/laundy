import { z } from "zod";
import { getMonday, toDays } from "@/components/forms/calendar-days";
import { t } from "@/lib/i18n";
import type { ReportPeriod } from "@/lib/services/api/reports/reports.api";
import { describeRange, monthOf, type DayRange } from "@/lib/utils/day-range";

/** The backend refuses more. A year with a leap day. */
export const MAX_DAYS = 366;

const DAY_MS = 24 * 60 * 60_000;

/** The parts of the address. Without any, it is this month. */
export type ReportSearch = {
  period?: ReportPeriod;
  day?: string;
  from?: string;
  to?: string;
};

/** Both days included. */
export const countDays = ({ from, to }: DayRange) =>
  (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;

export const isAllowedRange = (range: DayRange) =>
  countDays(range) >= 1 && countDays(range) <= MAX_DAYS;

const optionalDay = z.iso.date().optional().catch(undefined);

/** Anything that isn't a real period opens this month. */
export const reportSearchSchema = z
  .object({
    period: z
      .enum(["day", "week", "month", "custom"])
      .optional()
      .catch(undefined),
    day: optionalDay,
    from: optionalDay,
    to: optionalDay,
  })
  .transform(({ period, day, from, to }): ReportSearch => {
    if (period !== "custom") {
      return { period, day };
    }

    return from && to && isAllowedRange({ from, to })
      ? { period, from, to }
      : {};
  });

/** The days that an address asks for, while the report is still loading. */
export function toRange({
  period = "month",
  day,
  from,
  to,
}: ReportSearch): DayRange | undefined {
  if (period === "custom") {
    return from && to ? { from, to } : undefined;
  }

  if (!day) {
    return undefined;
  }

  if (period === "day") {
    return { from: day, to: day };
  }

  if (period === "month") {
    return monthOf(day);
  }

  const monday = getMonday(day);

  return { from: monday, to: shiftDay(monday, 6) };
}

export const shiftDay = (day: string, days: number): string =>
  toDays(day, 1, days)[0]?.date ?? day;

/** How an amount compares with the one before, such as "8% more than in …". */
export function describeChange(
  amount: number,
  before: number,
  { from, previous }: DayRange & { previous: DayRange },
): string {
  const period = describeRange(previous, {
    withYear: previous.from.slice(0, 4) !== from.slice(0, 4),
  });

  if (before === 0) {
    return t("Nothing in the period before ({period})", { period });
  }

  const percent = Math.round((Math.abs(amount - before) / before) * 100);

  if (percent === 0) {
    return t("About the same as {period}", { period });
  }

  return amount > before
    ? t("{percent}% more than {period}", { percent, period })
    : t("{percent}% less than {period}", { percent, period });
}
