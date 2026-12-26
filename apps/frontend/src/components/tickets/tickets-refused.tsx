import { Link } from "@tanstack/react-router";
import { Page } from "@/components/shop/page";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";

/** Tickets are only for people with a role, and only at the shop. */
export const canSeeTickets = ({ context, roles }: ShopSession) =>
  context === "shop" && roles.length > 0;

/** For everyone else. */
export function TicketsRefused({ session }: { session: ShopSession }) {
  return (
    <Page>
      <Alert>
        <AlertTitle>Tickets can&apos;t be viewed here</AlertTitle>
        <AlertDescription>
          {session.context === "shop" ? (
            "This account has no role at this shop yet. Ask the owner for one."
          ) : (
            <p>
              Tickets can only be opened at the shop. You can see which ones are
              late in the <Link to="/">overview</Link>.
            </p>
          )}
        </AlertDescription>
      </Alert>
    </Page>
  );
}
