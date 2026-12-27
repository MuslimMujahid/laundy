import { createFileRoute } from "@tanstack/react-router";
import { Promos } from "@/components/promos/promos";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { t } from "@/lib/i18n";

export const Route = createFileRoute("/settings/promos")({
  head: () => ({ meta: [{ title: `${t("Promos")} · Laundy` }] }),
  component: PromosPage,
});

function PromosPage() {
  return (
    <SettingsFrame>
      {({ shop, membershipId }) => (
        <Promos membershipId={membershipId} timeZone={shop.timeZone} />
      )}
    </SettingsFrame>
  );
}
