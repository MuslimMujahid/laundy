import { createFileRoute } from "@tanstack/react-router";
import { Page } from "@/components/shop/page";
import { ShopLayout } from "@/components/shop/shop-layout";
import { ShopDetailsPage } from "@/components/shop-details/shop-details";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { t } from "@/lib/i18n";

export const Route = createFileRoute("/shop-details")({
  head: () => ({ meta: [{ title: `${t("Shop details")} · Laundy` }] }),
  component: ShopDetailsRoute,
});

function ShopDetailsRoute() {
  return (
    <ShopLayout>
      {(session) =>
        session.roles.includes("owner") ? (
          <ShopDetailsPage key={session.membershipId} session={session} />
        ) : (
          <Page>
            <Alert>
              <AlertTitle>{t("Shop details can't be changed here")}</AlertTitle>
              <AlertDescription>
                {t("Only the owner sets what a nota says about the shop.")}
              </AlertDescription>
            </Alert>
          </Page>
        )
      }
    </ShopLayout>
  );
}
