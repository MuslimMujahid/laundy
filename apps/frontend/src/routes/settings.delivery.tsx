import { createFileRoute } from "@tanstack/react-router";
import { DeliverySettingsPage } from "@/components/delivery/delivery-settings";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { t } from "@/lib/i18n";

export const Route = createFileRoute("/settings/delivery")({
  head: () => ({ meta: [{ title: `${t("Pickup and delivery")} · Laundy` }] }),
  component: DeliveryPage,
});

function DeliveryPage() {
  return (
    <SettingsFrame>
      {({ shop, membershipId }) => (
        <DeliverySettingsPage
          membershipId={membershipId}
          timeZone={shop.timeZone}
        />
      )}
    </SettingsFrame>
  );
}
