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
      {() => <TicketView key={reference} reference={reference} />}
    </ShopLayout>
  );
}
