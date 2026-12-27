import type { ReactNode } from "react";
import { Page } from "@/components/shop/page";
import { ShopLayout } from "@/components/shop/shop-layout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";

type PricesForOwnerProps = { children: (session: ShopSession) => ReactNode };

/** One of the pages about prices, which only an owner may open. */
export function PricesForOwner({ children }: PricesForOwnerProps) {
  return (
    <ShopLayout>
      {(session) =>
        session.roles.includes("owner") ? (
          children(session)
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
