import { createFileRoute } from "@tanstack/react-router";
import { Prices } from "@/components/prices/prices";
import { Page } from "@/components/shop/page";
import { ShopLayout } from "@/components/shop/shop-layout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export const Route = createFileRoute("/prices")({
  head: () => ({ meta: [{ title: "Prices · Laundy" }] }),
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
              <AlertTitle>Prices can&apos;t be changed here</AlertTitle>
              <AlertDescription>
                Only the owner sets the prices.
              </AlertDescription>
            </Alert>
          </Page>
        )
      }
    </ShopLayout>
  );
}
