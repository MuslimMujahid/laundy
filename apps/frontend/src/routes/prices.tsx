import { createFileRoute } from "@tanstack/react-router";
import { PricesForOwner } from "@/components/prices/prices-for-owner";
import { Prices } from "@/components/prices/prices";

export const Route = createFileRoute("/prices")({
  head: () => ({ meta: [{ title: "Prices · Laundy" }] }),
  component: PricesPage,
});

function PricesPage() {
  return (
    <PricesForOwner>
      {({ shop, membershipId }) => (
        <Prices membershipId={membershipId} timeZone={shop.timeZone} />
      )}
    </PricesForOwner>
  );
}
