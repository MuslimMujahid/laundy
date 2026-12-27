import { createFileRoute } from "@tanstack/react-router";
import { Whatsapp } from "@/components/whatsapp/whatsapp";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { t } from "@/lib/i18n";

export const Route = createFileRoute("/settings/whatsapp")({
  head: () => ({ meta: [{ title: `${t("WhatsApp messages")} · Laundy` }] }),
  component: WhatsappPage,
});

function WhatsappPage() {
  return (
    <SettingsFrame>
      {(session) => <Whatsapp key={session.membershipId} session={session} />}
    </SettingsFrame>
  );
}
