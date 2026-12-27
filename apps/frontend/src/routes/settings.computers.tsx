import { createFileRoute } from "@tanstack/react-router";
import { Computers } from "@/components/computers/computers";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { t } from "@/lib/i18n";

export const Route = createFileRoute("/settings/computers")({
  head: () => ({ meta: [{ title: `${t("Computers")} · Laundy` }] }),
  component: ComputersPage,
});

function ComputersPage() {
  return (
    <SettingsFrame>
      {(session, { signOut }) => (
        <Computers session={session} onSignOut={signOut} />
      )}
    </SettingsFrame>
  );
}
