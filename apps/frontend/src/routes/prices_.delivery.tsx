import { createFileRoute } from "@tanstack/react-router";
import { DeliverySettingsPage } from "@/components/delivery/delivery-settings";
import { PricesForOwner } from "@/components/prices/prices-for-owner";
import { t } from "@/lib/i18n";

export const Route = createFileRoute("/prices_/delivery")({
  head: () => ({ meta: [{ title: `${t("Pickup and delivery")} · Laundy` }] }),
  component: DeliveryPage,
});

function DeliveryPage() {
  return (
    <PricesForOwner>
      {({ shop, membershipId }) => (
        <DeliverySettingsPage
          membershipId={membershipId}
          timeZone={shop.timeZone}
        />
      )}
    </PricesForOwner>
  );
}
