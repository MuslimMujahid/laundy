import { TicketNumber } from "@/components/payments/ticket-number";
import type { ShopReport } from "@/lib/services/api/reports/reports.api";
import { describeLateness, formatShopTime } from "@/lib/utils/shop-time";
import {
  countOrders,
  Headline,
  Listed,
  MoreDetails,
  ReportCard,
  Row,
} from "./report-card";

const MINUTE_MS = 60_000;

type ReportPromisesProps = {
  promises: ShopReport["promises"];
  timeZone: string;
  isAtShop: boolean;
};

/** Whether laundry was ready when the shop said it would be. */
export function ReportPromises({
  promises: { inTime, late, open, unknown, changed, averageLateMs, tickets },
  timeZone,
  isAtShop,
}: ReportPromisesProps) {
  const due = inTime + late;

  return (
    <ReportCard
      title="Ready when promised"
      description="Orders promised for these days."
    >
      <Headline value={due === 0 ? "None due yet" : `${inTime} of ${due}`}>
        {averageLateMs === null ? null : (
          <p>
            {averageLateMs < MINUTE_MS
              ? "The late ones took less than a minute longer"
              : `The late ones were ${describeLateness(averageLateMs)} on average`}
          </p>
        )}
        {changed > 0 ? (
          <p>
            The promised time was moved for {countOrders(changed)}, and the new
            one counts
          </p>
        ) : null}
      </Headline>
      <ul aria-label="Promises" className="divide-y border-t">
        <Row label="Ready in time" value={String(inTime)} />
        <Row label="Late" value={String(late)} />
        {open > 0 ? <Row label="Not due yet" value={String(open)} /> : null}
        {unknown > 0 ? (
          <Row
            label="Not known"
            detail="The records about it were lost"
            value={String(unknown)}
          />
        ) : null}
      </ul>
      {late > 0 ? (
        <MoreDetails label="Show the late orders">
          <Listed shown={tickets.length} total={late} order="latest" />
          <ul aria-label="Late orders" className="divide-y">
            {tickets.map(({ reference, promisedAt, readyAt }) => (
              <li key={reference} className="py-2.5">
                <p>
                  <TicketNumber reference={reference} isLink={isAtShop} />{" "}
                  <span className="font-semibold">
                    {readyAt === null
                      ? "Still not ready"
                      : describeLateness(
                          Date.parse(readyAt) - Date.parse(promisedAt),
                        )}
                  </span>
                </p>{" "}
                <p className="mx-2 text-sm text-muted-foreground">
                  Promised for {formatShopTime(promisedAt, timeZone)}
                </p>
              </li>
            ))}
          </ul>
        </MoreDetails>
      ) : null}
    </ReportCard>
  );
}
