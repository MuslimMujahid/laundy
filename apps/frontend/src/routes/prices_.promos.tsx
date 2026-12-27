import { createFileRoute } from "@tanstack/react-router";
import { PricesForOwner } from "@/components/prices/prices-for-owner";
import { Promos } from "@/components/promos/promos";

export const Route = createFileRoute("/prices_/promos")({
  head: () => ({ meta: [{ title: "Promos · Laundy" }] }),
  component: PromosPage,
});

function PromosPage() {
  return (
    <PricesForOwner>
      {({ shop, membershipId }) => (
        <Promos membershipId={membershipId} timeZone={shop.timeZone} />
      )}
    </PricesForOwner>
  );
}
