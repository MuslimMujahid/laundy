import { createFileRoute } from "@tanstack/react-router";
import { PricesForOwner } from "@/components/prices/prices-for-owner";
import { Promos } from "@/components/promos/promos";
import { t } from "@/lib/i18n";

export const Route = createFileRoute("/prices_/promos")({
  head: () => ({ meta: [{ title: `${t("Promos")} · Laundy` }] }),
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
