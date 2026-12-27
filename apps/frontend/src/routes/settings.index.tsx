import { createFileRoute } from "@tanstack/react-router";
import { SettingsForOwner } from "@/components/settings/settings-frame";
import { SettingsList } from "@/components/settings/settings-list";
import { t } from "@/lib/i18n";

export const Route = createFileRoute("/settings/")({
  head: () => ({ meta: [{ title: `${t("Settings")} · Laundy` }] }),
  component: SettingsPage,
});

function SettingsPage() {
  return <SettingsForOwner>{() => <SettingsList />}</SettingsForOwner>;
}
