import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { z } from "zod";
import { Page } from "@/components/shop/page";
import { ShopLayout } from "@/components/shop/shop-layout";
import { TicketDesk } from "@/components/tickets/ticket-desk";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
        if (session.context === "shop" && session.roles.length > 0) {
          return (
            <TicketDesk list={list} reference={reference} session={session} />
          );
        }

        return (
          <Page>
            <Alert>
              <AlertTitle>Tickets can&apos;t be viewed here</AlertTitle>
              <AlertDescription>
                {session.context === "shop" ? (
                  "This account has no role at this shop yet. Ask the owner for one."
                ) : (
                  <p>
                    Tickets can only be opened at the shop. You can see which
                    ones are late in the <Link to="/">overview</Link>.
                  </p>
                )}
              </AlertDescription>
            </Alert>
          </Page>
        );
      }}
    </ShopLayout>
  );
}
