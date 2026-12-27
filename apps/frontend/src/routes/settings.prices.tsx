import { createFileRoute } from "@tanstack/react-router";
import { Prices } from "@/components/prices/prices";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { t } from "@/lib/i18n";

export const Route = createFileRoute("/settings/prices")({
  head: () => ({ meta: [{ title: `${t("Prices")} · Laundy` }] }),
  component: PricesPage,
});

function PricesPage() {
  return (
    <SettingsFrame>
      {({ shop, membershipId }) => (
        <Prices membershipId={membershipId} timeZone={shop.timeZone} />
      )}
    </SettingsFrame>
  );
}
