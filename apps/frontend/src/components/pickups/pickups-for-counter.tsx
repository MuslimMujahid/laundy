import type { ReactNode } from "react";
import { Page } from "@/components/shop/page";
import { ShopLayout } from "@/components/shop/shop-layout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { t } from "@/lib/i18n";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import { hasPickups } from "./has-pickups";

/** Why this person can't use it here, or null. */
function whyRefused({ context, roles, shop }: ShopSession): string | null {
  if (context !== "shop") {
    return t("Home pickups can only be opened at the shop.");
  }

  if (!roles.includes("counter")) {
    return t("Home pickups are for counter staff.");
  }

  return hasPickups(shop)
    ? null
    : t(
        "This shop doesn't fetch laundry from customers. An owner can turn it on under Settings.",
      );
}

/** The addresses are for counter staff at the shop, and nobody else. */
export function PickupsForCounter({
  children,
}: {
  children: (session: ShopSession) => ReactNode;
}) {
  return (
    <ShopLayout>
      {(session) => {
        const reason = whyRefused(session);

        return reason === null ? (
          children(session)
        ) : (
          <Page>
            <Alert>
              <AlertTitle>{t("There are no home pickups here")}</AlertTitle>
              <AlertDescription>{reason}</AlertDescription>
            </Alert>
          </Page>
        );
      }}
    </ShopLayout>
  );
}
