import { Link } from "@tanstack/react-router";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import type { ReportPeriod } from "@/lib/services/api/reports/reports.api";
import { cn } from "@/lib/utils/cn";
import { describeRange, type DayRange } from "@/lib/utils/day-range";
import { DatesForm } from "./dates-form";
import { shiftDay, toRange, type ReportSearch } from "./report-period";

type SteppedPeriod = Exclude<ReportPeriod, "custom">;

const PERIODS: Record<
  SteppedPeriod,
  Record<"label" | "current" | "previous" | "next", () => string>
> = {
  day: {
    label: () => t("Day"),
    current: () => t("Today"),
    previous: () => t("Previous day"),
    next: () => t("Next day"),
  },
  week: {
    label: () => t("Week"),
    current: () => t("This week"),
    previous: () => t("Previous week"),
    next: () => t("Next week"),
  },
  month: {
    label: () => t("Month"),
    current: () => t("This month"),
    previous: () => t("Previous month"),
    next: () => t("Next month"),
  },
};

const STEPPED = ["day", "week", "month"] as const satisfies SteppedPeriod[];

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
    <nav aria-label={t("Period")} className="flex flex-col gap-4">
      <ul className="grid grid-cols-[repeat(4,auto)] gap-2 sm:flex">
        {STEPPED.map((option) => (
          <li key={option}>
            <PeriodLink
              isChosen={option === period}
              search={toSearch(option, day)}
            >
              {PERIODS[option].label()}
            </PeriodLink>
          </li>
        ))}
        <li>
          <PeriodLink
            isChosen={period === "custom"}
            search={range ? { period: "custom", ...range } : {}}
          >
            {t("Dates")}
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
        "w-full px-2 sm:px-5",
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
  const labels = PERIODS[period];

  // The next one may be the current one, which has the shorter address.
  const leadsToCurrent =
    today !== undefined && next <= today && today <= lastDayAfter(period, next);

  return (
    <div className="flex min-h-11 flex-wrap items-center gap-3">
      <div className="flex max-w-full items-center gap-3">
        <Link
          to="/reports"
          search={toSearch(period, shiftDay(range.from, -1))}
          aria-label={labels.previous()}
          className={linkClass}
        >
          <ChevronLeftIcon aria-hidden="true" />
        </Link>
        <p aria-live="polite" className="min-w-0 text-lg font-bold">
          {isCurrent ? `${labels.current()}, ` : null}
          {describeRange(range, { withYear: true })}
        </p>
        {hasNext ? (
          <Link
            to="/reports"
            search={toSearch(period, leadsToCurrent ? undefined : next)}
            aria-label={labels.next()}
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
          {labels.current()}
        </Link>
      ) : null}
    </div>
  );
}

const lastDayAfter = (period: SteppedPeriod, day: string): string =>
  toRange({ period, day })?.to ?? day;
