import { ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { describeMethod } from "@/components/payments/payment-labels";
import { PaymentPhoto } from "@/components/payments/payment-photo";
import { Button } from "@/components/ui/button";
import { rich, t } from "@/lib/i18n";
import type {
  Correction,
  DeliveryChange,
  DeliveryTerms,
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
import { describeChange } from "./progress-labels";
import { findDelivered } from "./trips";

/** Says what a payment has instead of a photo, or that this person can't see it. */
function toPaymentDetails(
  { hasPhoto, missingPhotoReason }: Payment,
  canSeePhoto: boolean,
): string[] {
  if (missingPhotoReason !== null) {
    return [t("No photo: {reason}", { reason: missingPhotoReason })];
  }

  return hasPhoto && !canSeePhoto ? [t("With a photo")] : [];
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
    [t("Customer name"), before.customerName, after.customerName],
    [
      t("Phone"),
      before.customerPhone ?? t("none"),
      after.customerPhone ?? t("none"),
    ],
    [
      t("Promised for"),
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
      t("Discount"),
      formatRupiah(before.discountIdr),
      formatRupiah(after.discountIdr),
    ],
    [t("Total"), formatRupiah(before.totalIdr), formatRupiah(after.totalIdr)],
  ];

  return [
    t("Reason: {reason}", { reason }),
    ...values
      .filter(([, from, to]) => from !== to)
      .map(([name = "", from = "", to = ""]) =>
        t("{name}: from {from} to {to}", { name, from, to }),
      ),
  ];
}

function toDeliveryTitle({ before, after }: DeliveryChange): string {
  if (!before.delivery) {
    return after.delivery
      ? t("Changed to home delivery")
      : t("Pickup fee changed");
  }

  return after.delivery
    ? t("Delivery changed")
    : t("Changed to collection at the shop");
}

/** What changed about a delivery, value by value. */
function toDeliveryDetails(
  { before, after, checkedBy, addedPhone }: DeliveryChange,
  timeZone: string,
): string[] {
  const describe = ({ delivery, fee, totalIdr }: DeliveryTerms) => [
    delivery?.address ?? t("none"),
    delivery?.note ?? t("none"),
    delivery ? formatShopTime(delivery.deliverAt, timeZone) : t("none"),
    fee ? `${fee.name}, ${formatRupiah(fee.amountIdr)}` : t("none"),
    formatRupiah(totalIdr),
  ];

  const names = [
    t("Address"),
    t("How to find it"),
    t("Planned delivery"),
    t("Fee"),
    t("Total"),
  ];

  const from = describe(before);
  const to = describe(after);

  return [
    ...names.flatMap((name, index) =>
      from[index] === to[index]
        ? []
        : [
            t("{name}: from {from} to {to}", {
              name,
              from: from[index] ?? "",
              to: to[index] ?? "",
            }),
          ],
    ),
    ...(addedPhone
      ? [t("Added the phone number {phone}", { phone: addedPhone })]
      : []),
    ...(checkedBy === "phone_call"
      ? [t("Checked by calling the customer")]
      : []),
    ...(checkedBy === "ticket_shown"
      ? [t("Checked with the customer's ticket")]
      : []),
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
      title: describeChange[kind](
        lines.find(({ id }) => id === lineId)?.label ?? "",
      ),
      details: reason === null ? [] : [t("Reason: {reason}", { reason })],
      staffName,
      at: changedAt,
    }),
  );

  if (payment && !isFromCheck(payment)) {
    entries.push({
      actionId: payment.actionId,
      title: t("Paid {amount}{how}", {
        amount: formatRupiah(payment.amountIdr),
        how: describeMethod(payment.method),
      }),
      details: toPaymentDetails(payment, canSeePhoto),
      staffName: payment.staffName,
      at: payment.recordedAt,
    });
  }

  for (const change of ticket.deliveryChanges) {
    entries.push({
      actionId: change.actionId,
      title: toDeliveryTitle(change),
      details: toDeliveryDetails(change, ticket.timeZone),
      staffName: change.staffName,
      at: change.changedAt,
    });
  }

  for (const { outcome, ...trip } of ticket.trips) {
    entries.push({
      actionId: trip.actionId,
      title: t("Left with {name}", { name: trip.courierName }),
      details: [],
      staffName: trip.staffName,
      at: trip.departedAt,
    });

    if (outcome && !isFromCheck(outcome)) {
      entries.push({
        actionId: outcome.actionId,
        title:
          outcome.result === "delivered"
            ? t("Delivered to {name}", { name: outcome.receivedBy ?? "" })
            : t("Brought back"),
        details:
          outcome.returnReason === null
            ? []
            : [t("Reason: {reason}", { reason: outcome.returnReason })],
        staffName: outcome.staffName,
        at: outcome.endedAt,
      });
    }
  }

  // A delivery says so by itself.
  if (collection && !isFromCheck(collection) && !findDelivered(ticket)) {
    entries.push({
      actionId: collection.actionId,
      title: t("Collected by the customer"),
      details: [],
      staffName: collection.staffName,
      at: collection.collectedAt,
    });
  }

  for (const { actionId, result, recordsUntil, ...check } of checks) {
    entries.push({
      actionId,
      title: t("Checked after the backup: {result}", {
        result: CHECK_LABELS[result](),
      }),
      details: [
        t("The records from after {time} were lost", {
          time: formatShopTime(recordsUntil, ticket.timeZone),
        }),
      ],
      staffName: check.staffName,
      at: check.checkedAt,
    });
  }

  for (const correction of ticket.corrections) {
    entries.push({
      actionId: correction.actionId,
      title: t("Corrected"),
      details: toCorrectionDetails(correction, ticket),
      staffName: correction.staffName,
      at: correction.correctedAt,
    });
  }

  if (cancellation) {
    entries.push({
      actionId: cancellation.actionId,
      title: t("Cancelled"),
      details: [
        t("Reason: {reason}", { reason: cancellation.reason }),
        ...(payment && cancellation.refundMethod
          ? [
              t("Gave back {amount}{how}", {
                amount: formatRupiah(payment.amountIdr),
                how: describeMethod(cancellation.refundMethod),
              }),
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
      title: t("Put on hold: {kind}", { kind: HOLD_LABELS[kind]() }),
      details: [t("Reason: {reason}", { reason: hold.reason })],
      staffName: hold.staffName,
      at: hold.openedAt,
    });

    if (resolution) {
      const { actionId, proof, note, staffName, resolvedAt } = resolution;

      entries.push({
        actionId,
        title: t("Hold settled: {kind}", { kind: HOLD_LABELS[kind]() }),
        details: [
          ...(proof
            ? [t("Proof: {proof}", { proof: PROOF_LABELS[proof]() })]
            : []),
          t("Note: {note}", { note }),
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
      aria-label={t("History")}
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
              {t("History")}{" "}
              <span className="ml-1 font-normal text-muted-foreground">
                {last ? (
                  <>
                    {history.length === 1
                      ? t("1 entry")
                      : t("{count} entries", { count: history.length })}
                    {isOpen ? null : (
                      <>
                        {rich(", last {by}{time}", {
                          by: (
                            <span className="hidden @2xl:inline">
                              {t("by {name}", { name: last.staffName })}{" "}
                            </span>
                          ),
                          time: describePast(last.at, timeZone, now),
                        })}
                      </>
                    )}
                  </>
                ) : (
                  t("Nothing since intake")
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
            <p className="font-semibold">
              {ticket.pickup
                ? t("Taken in, from home pickup {reference}", {
                    reference: ticket.pickup.reference,
                  })
                : t("Taken in")}
            </p>
            <p className="text-muted-foreground">
              {formatShopTime(intakeAt, timeZone)}
            </p>
          </li>
        </ol>
      </div>
    </section>
  );
}
