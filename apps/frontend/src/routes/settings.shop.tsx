import { createFileRoute } from "@tanstack/react-router";
import { ShopSettings } from "@/components/shop-details/shop-settings";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { t } from "@/lib/i18n";

export const Route = createFileRoute("/settings/shop")({
  head: () => ({ meta: [{ title: `${t("Shop")} · Laundy` }] }),
  component: ShopSettingsPage,
});

function ShopSettingsPage() {
  return (
    <SettingsFrame>
      {(session) => (
        <ShopSettings key={session.membershipId} session={session} />
      )}
    </SettingsFrame>
  );
}
