import { useState, type KeyboardEvent } from "react";
import { t } from "@/lib/i18n";
import type { ShopReport } from "@/lib/services/api/reports/reports.api";
import { cn } from "@/lib/utils/cn";
import { formatRupiah } from "@/lib/utils/pricing";
import { toBuckets, type MoneyBucket } from "./money-buckets";
import { MoreDetails, ReportCard } from "./report-card";

const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };

const describe = ({ name, receivedIdr, refundedIdr }: MoneyBucket) =>
  refundedIdr > 0
    ? t("{name}: {amount}, {refunded} given back", {
        name,
        amount: formatRupiah(receivedIdr),
        refunded: formatRupiah(refundedIdr),
      })
    : `${name}: ${formatRupiah(receivedIdr)}`;

/** When the money came in. The bars are what was received, before refunds. */
export function MoneyChart({ report }: { report: ShopReport }) {
  const { unit, buckets } = toBuckets(report);
  const [shownKey, setShownKey] = useState<string | null>(null);

  const highest = buckets.reduce((best, bucket) =>
    bucket.receivedIdr > best.receivedIdr ? bucket : best,
  );

  const shown = buckets.find(({ key }) => key === shownKey);

  const withMoney = buckets.filter(
    ({ receivedIdr, refundedIdr }) => receivedIdr > 0 || refundedIdr > 0,
  );

  const move = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = STEPS[event.key];
    const { parentElement } = event.currentTarget;

    if (step !== undefined && parentElement) {
      event.preventDefault();
      const bars = [...parentElement.children] as HTMLElement[];

      bars[bars.indexOf(event.currentTarget) + step]?.focus();
    }
  };

  const title =
    unit === "day" ? t("Received per day") : t("Received per month");

  if (withMoney.length === 0) {
    return (
      <ReportCard title={title}>
        <p>{t("Nothing yet")}</p>
      </ReportCard>
    );
  }

  return (
    <ReportCard title={title}>
      <p className="min-h-6 text-muted-foreground">
        {shown
          ? describe(shown)
          : unit === "day"
            ? t("Highest on {day}", { day: describe(highest) })
            : t("Highest in {month}", { month: describe(highest) })}
      </p>
      <div className="flex flex-col gap-1">
        <div
          role="group"
          aria-label={t(
            "{title}. Use the arrow keys to go from one to the next.",
            {
              title,
            },
          )}
          className="flex h-44 items-stretch border-b border-input"
          onPointerLeave={() => setShownKey(null)}
        >
          {buckets.map((bucket) => (
            <button
              key={bucket.key}
              type="button"
              aria-label={describe(bucket)}
              // One stop for Tab, or a month would be 31 of them.
              tabIndex={bucket.key === (shown ?? highest).key ? 0 : -1}
              className="group/bar flex min-w-0 flex-1 cursor-pointer items-end justify-center rounded-t-sm px-px hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
              onPointerEnter={() => setShownKey(bucket.key)}
              onFocus={() => setShownKey(bucket.key)}
              onBlur={() => setShownKey(null)}
              onClick={() => setShownKey(bucket.key)}
              onKeyDown={move}
            >
              <span
                className={cn(
                  "w-full max-w-6 rounded-t-[4px] bg-primary",
                  shown && shown.key !== bucket.key && "opacity-45",
                  bucket.receivedIdr > 0 && "min-h-0.5",
                )}
                style={{
                  height: `${(bucket.receivedIdr / (highest.receivedIdr || 1)) * 100}%`,
                }}
              />
            </button>
          ))}
        </div>
        <div aria-hidden="true" className="flex text-sm text-muted-foreground">
          {buckets.map(({ key, tick }) => (
            <span
              key={key}
              className="flex min-w-0 flex-1 justify-center overflow-visible whitespace-nowrap"
            >
              {tick}
            </span>
          ))}
        </div>
      </div>
      <MoreDetails label={t("Show as a table")}>
        <table className="w-full tabular-nums">
          <caption className="sr-only">
            {t("{title}. What had no money isn't listed.", { title })}
          </caption>
          <thead className="text-left text-sm text-muted-foreground">
            <tr>
              <th scope="col" className="py-2 font-medium">
                {unit === "day" ? t("Day") : t("Month")}
              </th>
              <th scope="col" className="py-2 pl-3 text-right font-medium">
                {t("Received")}
              </th>
              <th scope="col" className="py-2 pl-3 text-right font-medium">
                {t("Given back")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {withMoney.map(({ key, name, receivedIdr, refundedIdr }) => (
              <tr key={key}>
                <th scope="row" className="py-2 text-left font-medium">
                  {name}
                </th>
                <td className="py-2 pl-3 text-right">
                  {formatRupiah(receivedIdr)}
                </td>
                <td className="py-2 pl-3 text-right">
                  {refundedIdr > 0 ? formatRupiah(refundedIdr) : "–"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </MoreDetails>
    </ReportCard>
  );
}
