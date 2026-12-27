import { toDays } from "@/components/forms/calendar-days";
import type { ShopReport } from "@/lib/services/api/reports/reports.api";
import { describeRange } from "@/lib/utils/day-range";
import { countDays } from "./report-period";

/** More bars than this are too thin to point at. */
const MOST_DAYS = 62;

export type MoneyBucket = {
  key: string;
  /** Such as "Monday 28 December", or "December 2026" if it is a month. */
  name: string;
  /** Under its bar. Empty where there is no room for it. */
  tick: string;
  receivedIdr: number;
  refundedIdr: number;
};

/** What was received on each day, or in each month of a long period. */
export function toBuckets({
  from,
  to,
  money,
}: Pick<ShopReport, "from" | "to" | "money">): {
  unit: "day" | "month";
  buckets: MoneyBucket[];
} {
  const count = countDays({ from, to });
  const unit = count > MOST_DAYS ? "month" : "day";
  const buckets = new Map<string, MoneyBucket>();

  for (const [index, { date, dayOfMonth }] of toDays(from, count).entries()) {
    const key = unit === "month" ? date.slice(0, 7) : date;

    if (!buckets.has(key)) {
      buckets.set(key, {
        key,
        name:
          unit === "month"
            ? formatDay(date, { month: "long", year: "numeric" })
            : describeRange({ from: date, to: date }),
        tick: getTick(date, dayOfMonth, { unit, count, index }),
        receivedIdr: 0,
        refundedIdr: 0,
      });
    }
  }

  for (const { day, received, refunded } of money.days) {
    const bucket = buckets.get(unit === "month" ? day.slice(0, 7) : day);

    if (bucket) {
      bucket.receivedIdr += received.amountIdr;
      bucket.refundedIdr += refunded.amountIdr;
    }
  }

  return { unit, buckets: [...buckets.values()] };
}

const formatDay = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Date(day).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });

function getTick(
  date: string,
  dayOfMonth: number,
  {
    unit,
    count,
    index,
  }: { unit: "day" | "month"; count: number; index: number },
): string {
  if (unit === "month") {
    return formatDay(date, { month: "narrow" });
  }

  if (count <= 7) {
    return formatDay(date, { weekday: "short" });
  }

  return index % 7 === 0 ? String(dayOfMonth) : "";
}
