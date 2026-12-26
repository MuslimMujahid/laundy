import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { ShopLayout } from "@/components/shop/shop-layout";
import { PendingActionsNotice } from "@/components/tickets/pending-actions-notice";
import { TicketBrowser } from "@/components/tickets/ticket-browser";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { TICKET_LISTS } from "@/lib/services/api/tickets/tickets.api";

export const Route = createFileRoute("/tickets/")({
  head: () => ({ meta: [{ title: "Tickets · Laundy" }] }),
  validateSearch: z.object({
    list: z.enum(TICKET_LISTS).optional().catch(undefined),
  }),
  component: TicketsPage,
});

function TicketsPage() {
  const { list = "unfinished" } = Route.useSearch();

  return (
    <ShopLayout>
      {({ shop, membershipId, roles, context, recoveries }) => {
        if (context === "shop" && roles.length > 0) {
          return (
            <>
              {roles.includes("counter") ? (
                <PendingActionsNotice shopId={shop.id} />
              ) : null}
              <TicketBrowser
                list={list}
                membershipId={membershipId}
                timeZone={shop.timeZone}
                recoveries={recoveries}
              />
            </>
          );
        }

        return (
          <Alert>
            <AlertTitle>Tickets can&apos;t be viewed here</AlertTitle>
            <AlertDescription>
              {context === "shop" ? (
                "This account has no role at this shop yet. Ask the owner for one."
              ) : (
                <p>
                  Tickets can only be opened at the shop. You can see which ones
                  are late in the <Link to="/">overview</Link>.
                </p>
              )}
            </AlertDescription>
          </Alert>
        );
      }}
    </ShopLayout>
  );
}
