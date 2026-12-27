import { Link } from "@tanstack/react-router";
import { Page } from "@/components/shop/page";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { rich, t } from "@/lib/i18n";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";

/** Tickets are only for people with a role, and only at the shop. */
export const canSeeTickets = ({ context, roles }: ShopSession) =>
  context === "shop" && roles.length > 0;

/** For everyone else. */
export function TicketsRefused({ session }: { session: ShopSession }) {
  return (
    <Page>
      <Alert>
        <AlertTitle>{t("Tickets can't be viewed here")}</AlertTitle>
        <AlertDescription>
          {session.context === "shop" ? (
            t(
              "This account has no role at this shop yet. Ask the owner for one.",
            )
          ) : (
            <p>
              {rich(
                "Tickets can only be opened at the shop. You can see which ones are late in the {link}.",
                { link: <Link to="/">{t("overview")}</Link> },
              )}
            </p>
          )}
        </AlertDescription>
      </Alert>
    </Page>
  );
}
