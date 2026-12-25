import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import { formatShopTime } from "@/lib/utils/shop-time";
import { CHANGE_LABELS } from "./progress-labels";

/** Who changed which service, newest first. */
export function TicketHistory({ ticket }: { ticket: Ticket }) {
  const { lines, changes, timeZone } = ticket;

  return (
    <section
      aria-labelledby="history-heading"
      className="flex flex-col gap-3 border-t pt-6"
    >
      <h2 id="history-heading" className="text-lg font-medium">
        History
      </h2>
      {changes.length === 0 ? (
        <p className="text-muted-foreground">No work has started yet.</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {changes.map(
            ({ actionId, lineId, kind, reason, staffName, changedAt }) => (
              <li key={actionId}>
                <p>
                  {CHANGE_LABELS[kind]}{" "}
                  {lines.find(({ id }) => id === lineId)?.label}
                </p>
                {reason === null ? null : (
                  <p className="break-words">Reason: {reason}</p>
                )}
                <p className="text-sm text-muted-foreground">
                  {staffName}, {formatShopTime(changedAt, timeZone)}
                </p>
              </li>
            ),
          )}
        </ol>
      )}
    </section>
  );
}
