import { createFileRoute } from "@tanstack/react-router";
import { Prices } from "@/components/prices/prices";
import { Page } from "@/components/shop/page";
import { ShopLayout } from "@/components/shop/shop-layout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { t } from "@/lib/i18n";

export const Route = createFileRoute("/prices")({
  head: () => ({ meta: [{ title: `${t("Prices")} · Laundy` }] }),
  component: PricesPage,
});

function PricesPage() {
  return (
    <ShopLayout>
      {({ shop, membershipId, roles }) =>
        roles.includes("owner") ? (
          <Prices membershipId={membershipId} timeZone={shop.timeZone} />
        ) : (
          <Page>
            <Alert>
              <AlertTitle>{t("Prices can't be changed here")}</AlertTitle>
              <AlertDescription>
                {t("Only the owner sets the prices.")}
              </AlertDescription>
            </Alert>
          </Page>
        )
      }
    </ShopLayout>
  );
}
