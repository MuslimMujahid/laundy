import { createFileRoute } from "@tanstack/react-router";
import { Page } from "@/components/shop/page";
import { ShopLayout } from "@/components/shop/shop-layout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Whatsapp } from "@/components/whatsapp/whatsapp";
import { t } from "@/lib/i18n";

export const Route = createFileRoute("/whatsapp")({
  head: () => ({ meta: [{ title: `${t("WhatsApp messages")} · Laundy` }] }),
  component: WhatsappPage,
});

function WhatsappPage() {
  return (
    <ShopLayout>
      {(session) =>
        session.roles.includes("owner") ? (
          <Whatsapp key={session.membershipId} session={session} />
        ) : (
          <Page>
            <Alert>
              <AlertTitle>{t("WhatsApp can't be changed here")}</AlertTitle>
              <AlertDescription>
                {t("Only the owner decides whether customers get messages.")}
              </AlertDescription>
            </Alert>
          </Page>
        )
      }
    </ShopLayout>
  );
}
