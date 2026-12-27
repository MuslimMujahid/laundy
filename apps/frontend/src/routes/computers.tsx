import { createFileRoute } from "@tanstack/react-router";
import { Computers } from "@/components/computers/computers";
import { Page } from "@/components/shop/page";
import { ShopLayout } from "@/components/shop/shop-layout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { t } from "@/lib/i18n";

export const Route = createFileRoute("/computers")({
  head: () => ({ meta: [{ title: `${t("Computers")} · Laundy` }] }),
  component: ComputersPage,
});

function ComputersPage() {
  return (
    <ShopLayout>
      {(session, { signOut }) =>
        session.roles.includes("owner") ? (
          <Computers session={session} onSignOut={signOut} />
        ) : (
          <Page>
            <Alert>
              <AlertTitle>{t("Computers can't be changed here")}</AlertTitle>
              <AlertDescription>
                {t("Only the owner decides which computers are in the shop.")}
              </AlertDescription>
            </Alert>
          </Page>
        )
      }
    </ShopLayout>
  );
}
