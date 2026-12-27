import { createFileRoute } from "@tanstack/react-router";
import { PricesForOwner } from "@/components/prices/prices-for-owner";
import { Prices } from "@/components/prices/prices";
import { t } from "@/lib/i18n";

export const Route = createFileRoute("/prices")({
  head: () => ({ meta: [{ title: `${t("Prices")} · Laundy` }] }),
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
