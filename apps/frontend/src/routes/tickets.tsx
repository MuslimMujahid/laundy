import { createFileRoute, useParams } from "@tanstack/react-router";
import { z } from "zod";
import { ShopLayout } from "@/components/shop/shop-layout";
import { TicketDesk } from "@/components/tickets/ticket-desk";
import {
  canSeeTickets,
  TicketsRefused,
} from "@/components/tickets/tickets-refused";
import { TICKET_LISTS } from "@/lib/services/api/tickets/tickets.api";

/**
 * The lists and the open ticket share this page, so that a list keeps its
 * place while staff go from ticket to ticket. The routes below it only say
 * which ticket is open.
 */
export const Route = createFileRoute("/tickets")({
  validateSearch: z.object({
    list: z.enum(TICKET_LISTS).optional().catch(undefined),
  }),
  component: TicketsPage,
});

function TicketsPage() {
  const { list = "unfinished" } = Route.useSearch();
  const { reference } = useParams({ strict: false });

  return (
    <ShopLayout hasSearchRow={reference === undefined}>
      {(session) => {
        if (canSeeTickets(session)) {
          return (
            <TicketDesk list={list} reference={reference} session={session} />
          );
        }

        return <TicketsRefused session={session} />;
      }}
    </ShopLayout>
  );
}
