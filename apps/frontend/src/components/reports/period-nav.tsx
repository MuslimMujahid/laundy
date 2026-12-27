import { Link } from "@tanstack/react-router";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { ReportPeriod } from "@/lib/services/api/reports/reports.api";
import { cn } from "@/lib/utils/cn";
import { describeRange, type DayRange } from "@/lib/utils/day-range";
import { DatesForm } from "./dates-form";
import { shiftDay, toRange, type ReportSearch } from "./report-period";

type SteppedPeriod = Exclude<ReportPeriod, "custom">;

const PERIODS: { period: SteppedPeriod; label: string; current: string }[] = [
  { period: "day", label: "Day", current: "Today" },
  { period: "week", label: "Week", current: "This week" },
  { period: "month", label: "Month", current: "This month" },
];

/** Leaves out what the address doesn't have to say. */
const toSearch = (period: SteppedPeriod, day?: string): ReportSearch => ({
  period: period === "month" ? undefined : period,
  day,
});

type PeriodNavProps = {
  period: ReportPeriod;
  /** Unknown while the current period is still loading. */
  range: DayRange | undefined;
  /** At the shop, by the server's clock. */
  today: string | undefined;
};

/** Which days the report is about. */
export function PeriodNav({ period, range, today }: PeriodNavProps) {
  const isCurrent =
    range !== undefined &&
    today !== undefined &&
    range.from <= today &&
    today <= range.to;

  // From a week in the past, "Month" leads to the month of that week.
  const day = range && !isCurrent ? range.from : undefined;

  return (
    <nav aria-label="Period" className="flex flex-col gap-4">
      <ul className="grid grid-cols-4 gap-2 sm:flex">
        {PERIODS.map((option) => (
          <li key={option.period}>
            <PeriodLink
              isChosen={option.period === period}
              search={toSearch(option.period, day)}
            >
              {option.label}
            </PeriodLink>
          </li>
        ))}
        <li>
          <PeriodLink
            isChosen={period === "custom"}
            search={range ? { period: "custom", ...range } : {}}
          >
            Dates
          </PeriodLink>
        </li>
      </ul>
      {period === "custom" && range ? (
        <DatesForm key={`${range.from} ${range.to}`} range={range} />
      ) : null}
      {period !== "custom" ? (
        <Steps
          period={period}
          range={range}
          today={today}
          isCurrent={isCurrent}
        />
      ) : null}
    </nav>
  );
}

type PeriodLinkProps = {
  isChosen: boolean;
  search: ReportSearch;
  children: string;
};

function PeriodLink({ isChosen, search, children }: PeriodLinkProps) {
  return (
    <Link
      to="/reports"
      search={search}
      aria-current={isChosen ? "true" : undefined}
      className={cn(
        buttonVariants({ variant: isChosen ? "default" : "outline" }),
        "w-full px-3 sm:px-5",
      )}
    >
      {children}
    </Link>
  );
}

type StepsProps = {
  period: SteppedPeriod;
  range: DayRange | undefined;
  today: string | undefined;
  isCurrent: boolean;
};

/** One period back or forward. There is nothing to see after this one. */
function Steps({ period, range, today, isCurrent }: StepsProps) {
  if (!range) {
    return <div className="min-h-11" />;
  }

  const linkClass = cn(buttonVariants({ variant: "outline" }), "px-3");
  const next = shiftDay(range.to, 1);
  const hasNext = today !== undefined && next <= today;
  const current = PERIODS.find((option) => option.period === period)?.current;

  // The next one may be the current one, which has the shorter address.
  const leadsToCurrent =
    today !== undefined && next <= today && today <= lastDayAfter(period, next);

  return (
    <div className="flex min-h-11 flex-wrap items-center gap-3">
      <div className="flex max-w-full items-center gap-3">
        <Link
          to="/reports"
          search={toSearch(period, shiftDay(range.from, -1))}
          aria-label={`Previous ${period}`}
          className={linkClass}
        >
          <ChevronLeftIcon aria-hidden="true" />
        </Link>
        <p aria-live="polite" className="min-w-0 text-lg font-bold">
          {isCurrent ? `${current}, ` : null}
          {describeRange(range, { withYear: true })}
        </p>
        {hasNext ? (
          <Link
            to="/reports"
            search={toSearch(period, leadsToCurrent ? undefined : next)}
            aria-label={`Next ${period}`}
            className={linkClass}
          >
            <ChevronRightIcon aria-hidden="true" />
          </Link>
        ) : null}
      </div>
      {today !== undefined && !isCurrent && !leadsToCurrent ? (
        <Link
          to="/reports"
          search={toSearch(period)}
          className={cn(buttonVariants({ variant: "outline" }))}
        >
          {current}
        </Link>
      ) : null}
    </div>
  );
}

const lastDayAfter = (period: SteppedPeriod, day: string): string =>
  toRange({ period, day })?.to ?? day;
