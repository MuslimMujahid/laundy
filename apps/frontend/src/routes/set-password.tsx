import { createFileRoute } from "@tanstack/react-router";
import { SetPassword } from "@/components/account/set-password";
import { FrontDoor } from "@/components/brand/front-door";
import { t, useLanguage } from "@/lib/i18n";

export const Route = createFileRoute("/set-password")({
  head: () => ({ meta: [{ title: `${t("Choose a password")} · Laundy` }] }),
  component: SetPasswordPage,
});

function SetPasswordPage() {
  useLanguage();

  return (
    <FrontDoor>
      <h1 className="text-3xl font-bold">{t("Choose a password")}</h1>
      <SetPassword />
    </FrontDoor>
  );
}
