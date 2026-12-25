import { createFileRoute } from "@tanstack/react-router";
import { ShopLayout } from "@/components/shop/shop-layout";
import { TicketView } from "@/components/tickets/ticket-view";

export const Route = createFileRoute("/tickets/$reference")({
  head: () => ({ meta: [{ title: "Ticket · Laundy" }] }),
  component: TicketPage,
});

function TicketPage() {
  const { reference } = Route.useParams();

  return (
    <ShopLayout>
      {({ shop, membershipId, roles, context }) => (
        <TicketView
          key={reference}
          reference={reference}
          membershipId={membershipId}
          canChangeProgress={context === "shop" && roles.includes("processing")}
          isCounterStaff={context === "shop" && roles.includes("counter")}
          isOwnerAtShop={context === "shop" && roles.includes("owner")}
          shop={shop}
        />
      )}
    </ShopLayout>
  );
}
