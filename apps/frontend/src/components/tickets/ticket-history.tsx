import { ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { describeMethod } from "@/components/payments/payment-labels";
import { PaymentPhoto } from "@/components/payments/payment-photo";
import { Button } from "@/components/ui/button";
import type {
  Correction,
  Payment,
  Ticket,
} from "@/lib/services/api/tickets/tickets.api";
import { formatQuantity, formatRupiah } from "@/lib/utils/pricing";
import {
  describePast,
  describeStaffMoment,
  formatShopTime,
} from "@/lib/utils/shop-time";
import { HOLD_LABELS, PROOF_LABELS } from "./hold-labels";
import { CHECK_LABELS } from "./check-labels";
import { CHANGE_LABELS } from "./progress-labels";

/** Says what a payment has instead of a photo, or that this person can't see it. */
function toPaymentDetails(
  { hasPhoto, missingPhotoReason }: Payment,
  canSeePhoto: boolean,
): string[] {
  if (missingPhotoReason !== null) {
    return [`No photo: ${missingPhotoReason}`];
  }

  return hasPhoto && !canSeePhoto ? ["With a photo"] : [];
}

type HistoryEntry = {
  actionId: string;
  title: string;
  /** More about it, line by line. */
  details: string[];
  staffName: string;
  at: string;
};

/** What a correction changed, value by value. */
function toCorrectionDetails(
  { reason, before, after, lines: corrected }: Correction,
  { lines, timeZone }: Ticket,
): string[] {
  const values = [
    ["Customer name", before.customerName, after.customerName],
    ["Phone", before.customerPhone ?? "none", after.customerPhone ?? "none"],
    [
      "Promised for",
      formatShopTime(before.promisedAt, timeZone),
      formatShopTime(after.promisedAt, timeZone),
    ],
    ...corrected.map((correction) => {
      const line = lines.find(({ id }) => id === correction.lineId);
      const unit = line?.unit ?? "piece";

      return [
        line?.label,
        formatQuantity(correction.before.quantity, unit),
        formatQuantity(correction.after.quantity, unit),
      ];
    }),
    [
      "Discount",
      formatRupiah(before.discountIdr),
      formatRupiah(after.discountIdr),
    ],
    ["Total", formatRupiah(before.totalIdr), formatRupiah(after.totalIdr)],
  ];

  return [
    `Reason: ${reason}`,
    ...values
      .filter(([, from, to]) => from !== to)
      .map(([name, from, to]) => `${name}: from ${from} to ${to}`),
  ];
}

/** Everything that happened to the ticket, newest first. */
function toHistory(ticket: Ticket, canSeePhoto: boolean): HistoryEntry[] {
  const { lines, changes, payment, collection, holds, cancellation, checks } =
    ticket;

  // A check says by itself what it recorded, and at another time than it
  // happened.
  const isFromCheck = ({ actionId }: { actionId: string }) =>
    checks.some((check) => check.actionId === actionId);

  const entries = changes.map(
    ({ actionId, lineId, kind, reason, staffName, changedAt }) => ({
      actionId,
      title: `${CHANGE_LABELS[kind]} ${lines.find(({ id }) => id === lineId)?.label}`,
      details: reason === null ? [] : [`Reason: ${reason}`],
      staffName,
      at: changedAt,
    }),
  );

  if (payment && !isFromCheck(payment)) {
    entries.push({
      actionId: payment.actionId,
      title: `Paid ${formatRupiah(payment.amountIdr)}${describeMethod(payment.method)}`,
      details: toPaymentDetails(payment, canSeePhoto),
      staffName: payment.staffName,
      at: payment.recordedAt,
    });
  }

  if (collection && !isFromCheck(collection)) {
    entries.push({
      actionId: collection.actionId,
      title: "Collected by the customer",
      details: [],
      staffName: collection.staffName,
      at: collection.collectedAt,
    });
  }

  for (const { actionId, result, recordsUntil, ...check } of checks) {
    entries.push({
      actionId,
      title: `Checked after the backup: ${CHECK_LABELS[result]}`,
      details: [
        `The records from after ${formatShopTime(recordsUntil, ticket.timeZone)} were lost`,
      ],
      staffName: check.staffName,
      at: check.checkedAt,
    });
  }

  for (const correction of ticket.corrections) {
    entries.push({
      actionId: correction.actionId,
      title: "Corrected",
      details: toCorrectionDetails(correction, ticket),
      staffName: correction.staffName,
      at: correction.correctedAt,
    });
  }

  if (cancellation) {
    entries.push({
      actionId: cancellation.actionId,
      title: "Cancelled",
      details: [
        `Reason: ${cancellation.reason}`,
        ...(payment && cancellation.refundMethod
          ? [
              `Gave back ${formatRupiah(payment.amountIdr)}${describeMethod(cancellation.refundMethod)}`,
            ]
          : []),
      ],
      staffName: cancellation.staffName,
      at: cancellation.cancelledAt,
    });
  }

  for (const { kind, resolution, ...hold } of holds) {
    entries.push({
      actionId: hold.actionId,
      title: `Put on hold: ${HOLD_LABELS[kind]}`,
      details: [`Reason: ${hold.reason}`],
      staffName: hold.staffName,
      at: hold.openedAt,
    });

    if (resolution) {
      const { actionId, proof, note, staffName, resolvedAt } = resolution;

      entries.push({
        actionId,
        title: `Hold settled: ${HOLD_LABELS[kind]}`,
        details: [
          ...(proof ? [`Proof: ${PROOF_LABELS[proof]}`] : []),
          `Note: ${note}`,
        ],
        staffName,
        at: resolvedAt,
      });
    }
  }

  return entries.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

type TicketHistoryProps = {
  ticket: Ticket;
  now: number;
  membershipId: string;
  /** Whether this person may see what a customer showed as proof. */
  canSeePhoto: boolean;
  /** What else can be done with the ticket, beside the title. */
  children?: ReactNode;
};

/** Who did what to the ticket, and when. Closed until someone asks. */
export function TicketHistory({
  ticket,
  now,
  membershipId,
  canSeePhoto,
  children,
}: TicketHistoryProps) {
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId();
  const { intakeAt, timeZone } = ticket;
  const history = toHistory(ticket, canSeePhoto);
  const [last] = history;

  return (
    <section
      aria-label="History"
      className="@container flex flex-col gap-4 @2xl:gap-5"
    >
      <div className="flex flex-col gap-3 @2xl:flex-row @2xl:flex-wrap @2xl:items-center @2xl:gap-x-6">
        <h2 className="min-w-0">
          <Button
            variant="link"
            size="inline"
            className="min-h-11 max-w-full text-left whitespace-normal"
            aria-expanded={isOpen}
            aria-controls={panelId}
            onClick={() => setIsOpen((open) => !open)}
          >
            <span>
              History{" "}
              <span className="ml-1 font-normal text-muted-foreground">
                {last ? (
                  <>
                    {history.length === 1
                      ? "1 entry"
                      : `${history.length} entries`}
                    {isOpen ? null : (
                      <>
                        , last{" "}
                        <span className="hidden @2xl:inline">
                          by {last.staffName}{" "}
                        </span>
                        {describePast(last.at, timeZone, now)}
                      </>
                    )}
                  </>
                ) : (
                  "Nothing since intake"
                )}
              </span>
            </span>
            {isOpen ? (
              <ChevronUpIcon aria-hidden="true" />
            ) : (
              <ChevronDownIcon aria-hidden="true" />
            )}
          </Button>
        </h2>
        {children}
      </div>
      <div id={panelId} hidden={!isOpen} className="soft-card px-4 @2xl:px-6">
        <ol className="divide-y">
          {history.map(({ actionId, title, details, staffName, at }) => (
            <li
              key={actionId}
              className="flex flex-col gap-1 py-3 @2xl:flex-row @2xl:items-baseline @2xl:justify-between @2xl:gap-6"
            >
              <div className="min-w-0">
                <p className="font-semibold">{title}</p>
                {details.map((detail) => (
                  <p key={detail} className="break-words">
                    {detail}
                  </p>
                ))}
                {canSeePhoto &&
                ticket.payment?.hasPhoto &&
                ticket.payment.actionId === actionId ? (
                  <PaymentPhoto
                    reference={ticket.reference}
                    actionId={actionId}
                    membershipId={membershipId}
                  />
                ) : null}
              </div>
              <p className="shrink-0 text-muted-foreground">
                {describeStaffMoment(staffName, at, timeZone, now)}
              </p>
            </li>
          ))}
          <li className="flex flex-col gap-1 py-3 @2xl:flex-row @2xl:items-baseline @2xl:justify-between @2xl:gap-6">
            <p className="font-semibold">Taken in</p>
            <p className="text-muted-foreground">
              {formatShopTime(intakeAt, timeZone)}
            </p>
          </li>
        </ol>
      </div>
    </section>
  );
}
