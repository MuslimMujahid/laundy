import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { ShopLayout } from "@/components/shop/shop-layout";
import { PendingPaymentsNotice } from "@/components/tickets/pending-payments-notice";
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
      {({ shop, membershipId, roles, context }) => {
        if (
          context === "shop" &&
          (roles.includes("counter") || roles.includes("processing"))
        ) {
          return (
            <>
              {roles.includes("counter") ? (
                <PendingPaymentsNotice shopId={shop.id} />
              ) : null}
              <TicketBrowser
                list={list}
                membershipId={membershipId}
                timeZone={shop.timeZone}
              />
            </>
          );
        }

        return (
          <Alert>
            <AlertTitle>Tickets can&apos;t be viewed here</AlertTitle>
            <AlertDescription>
              {context === "shop"
                ? "Only counter and processing staff can view tickets."
                : "Tickets can only be viewed at the shop."}
            </AlertDescription>
          </Alert>
        );
      }}
    </ShopLayout>
  );
}
