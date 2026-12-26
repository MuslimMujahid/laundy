import { createFileRoute } from "@tanstack/react-router";
import { NotaPage } from "@/components/nota/nota-page";
import { ShopLayout } from "@/components/shop/shop-layout";
import {
  canSeeTickets,
  TicketsRefused,
} from "@/components/tickets/tickets-refused";

export const Route = createFileRoute("/tickets_/$reference/nota")({
  // Browsers suggest the title as the name of the PDF.
  head: ({ params }) => ({
    meta: [{ title: `Nota ${params.reference} · Laundy` }],
  }),
  component: NotaRoute,
});

function NotaRoute() {
  const { reference } = Route.useParams();

  return (
    <ShopLayout>
      {(session) =>
        canSeeTickets(session) ? (
          <NotaPage
            key={reference}
            reference={reference}
            shopName={session.shop.name}
            isOwner={session.roles.includes("owner")}
          />
        ) : (
          <TicketsRefused session={session} />
        )
      }
    </ShopLayout>
  );
}
