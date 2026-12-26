import type {
  Correction,
  Ticket,
} from "@/lib/services/api/tickets/tickets.api";
import { formatQuantity, formatRupiah } from "@/lib/utils/pricing";
import { formatShopTime } from "@/lib/utils/shop-time";
import { HOLD_LABELS, PROOF_LABELS } from "./hold-labels";
import { CHECK_LABELS } from "./check-labels";
import { CHANGE_LABELS } from "./progress-labels";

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
function toHistory(ticket: Ticket): HistoryEntry[] {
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
      title: `Paid ${formatRupiah(payment.amountIdr)}`,
      details: [],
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
      details: [`Reason: ${cancellation.reason}`],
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

/** Who did what to the ticket, and when. */
export function TicketHistory({ ticket }: { ticket: Ticket }) {
  const history = toHistory(ticket);

  return (
    <section
      aria-labelledby="history-heading"
      className="flex flex-col gap-3 border-t pt-6"
    >
      <h2 id="history-heading" className="text-lg font-medium">
        History
      </h2>
      {history.length === 0 ? (
        <p className="text-muted-foreground">
          Nothing has happened since intake.
        </p>
      ) : (
        <ol className="flex flex-col gap-3">
          {history.map(({ actionId, title, details, staffName, at }) => (
            <li key={actionId}>
              <p>{title}</p>
              {details.map((detail) => (
                <p key={detail} className="break-words">
                  {detail}
                </p>
              ))}
              <p className="text-sm text-muted-foreground">
                {staffName}, {formatShopTime(at, ticket.timeZone)}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
