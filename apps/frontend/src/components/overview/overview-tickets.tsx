import { memo, useId } from "react";
import { TicketCard } from "@/components/tickets/ticket-card";
import type { OverviewList } from "@/lib/services/api/overview/overview.api";

type OverviewTicketsProps = {
  title: string;
  description?: string;
  list: OverviewList;
  empty?: string;
  isOverdue?: boolean;
};

/** Remembered, because the page looks at the clock every few seconds. */
export const OverviewTickets = memo(function OverviewTickets({
  title,
  description,
  list: { total, tickets },
  empty,
  isOverdue = false,
}: OverviewTicketsProps) {
  const titleId = useId();

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3">
      <h2 id={titleId} className="text-lg font-medium">
        {title}
      </h2>
      {description ? <p>{description}</p> : null}
      <p role="status" className="font-medium">
        {/* Read aloud when it changes, without the title above it. */}
        <span className="sr-only">{title}: </span>
        {total === 0 ? empty : `Showing ${tickets.length} of ${total}`}
      </p>
      {tickets.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {tickets.map((ticket) => (
            <TicketCard
              key={ticket.reference}
              title={<span className="font-medium">{ticket.reference}</span>}
              ticket={ticket}
              isOverdue={isOverdue}
              since={ticket.readyAt}
            />
          ))}
        </ul>
      ) : null}
    </section>
  );
});
