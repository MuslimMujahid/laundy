import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import { formatRupiah } from "@/lib/utils/pricing";
import { formatShopTime } from "@/lib/utils/shop-time";
import { CHANGE_LABELS } from "./progress-labels";

type HistoryEntry = {
  actionId: string;
  title: string;
  reason: string | null;
  staffName: string;
  at: string;
};

/** Everything that happened to the ticket, newest first. */
function toHistory({
  lines,
  changes,
  payment,
  collection,
}: Ticket): HistoryEntry[] {
  const entries = changes.map(
    ({ actionId, lineId, kind, reason, staffName, changedAt }) => ({
      actionId,
      title: `${CHANGE_LABELS[kind]} ${lines.find(({ id }) => id === lineId)?.label}`,
      reason,
      staffName,
      at: changedAt,
    }),
  );

  if (payment) {
    entries.push({
      actionId: payment.actionId,
      title: `Paid ${formatRupiah(payment.amountIdr)}`,
      reason: null,
      staffName: payment.staffName,
      at: payment.recordedAt,
    });
  }

  if (collection) {
    entries.push({
      actionId: collection.actionId,
      title: "Collected by the customer",
      reason: null,
      staffName: collection.staffName,
      at: collection.collectedAt,
    });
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
          {history.map(({ actionId, title, reason, staffName, at }) => (
            <li key={actionId}>
              <p>{title}</p>
              {reason === null ? null : (
                <p className="break-words">Reason: {reason}</p>
              )}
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
