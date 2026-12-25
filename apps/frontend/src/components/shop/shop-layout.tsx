import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { TicketLookup } from "@/components/tickets/ticket-lookup";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useLeaveShop } from "@/lib/hooks/use-leave-shop";
import { getErrorStatus, toApiError } from "@/lib/services/api/api";
import { useSignOut } from "@/lib/services/api/auth/auth.queries";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import { shopSessionQueryOptions } from "@/lib/services/api/shop/shop.queries";

const NAV_LINK = "text-sm font-medium underline-offset-4 hover:underline";

type ShopLayoutProps = {
  children: (session: ShopSession) => ReactNode;
};

/** The frame around every shop page. Renders the page once access is known. */
export function ShopLayout({ children }: ShopLayoutProps) {
  const sessionQuery = useQuery(shopSessionQueryOptions());

  const { isLeaving, leave } = useLeaveShop(
    sessionQuery.data?.data.membershipId,
  );

  const signOut = useSignOut();

  // Renders nothing from the shop until the sign-in page has loaded.
  if (isLeaving) {
    return <main className="p-6">Signed out.</main>;
  }

  const isRefused = getErrorStatus(sessionQuery.error) === 403;
  const session = isRefused ? undefined : sessionQuery.data?.data;

  return (
    <div className="flex min-h-screen flex-col bg-muted/40">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b bg-background px-6 py-3">
        <Link to="/" className="font-semibold">
          {session?.shop.name ?? "Laundy"}
        </Link>
        <div className="flex flex-wrap items-center gap-4">
          {session?.context === "shop" ? (
            <Link to="/tickets" className={NAV_LINK}>
              Tickets
            </Link>
          ) : null}
          {session?.roles.includes("owner") ? (
            <>
              <Link to="/prices" className={NAV_LINK}>
                Prices
              </Link>
              <Link to="/staff" className={NAV_LINK}>
                Staff
              </Link>
            </>
          ) : null}
          {session?.context === "shop" ? <TicketLookup /> : null}
          <Button
            variant="ghost"
            disabled={signOut.isPending}
            onClick={() =>
              signOut.mutate(undefined, {
                onSuccess: leave,
                // Only the reply may be lost. If the session has ended, this
                // gets a 401 and the page is left as usual.
                onError: () => void sessionQuery.refetch(),
              })
            }
          >
            {signOut.isPending ? "Signing out…" : "Sign out"}
          </Button>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-6">
        {signOut.isError ? (
          <Alert variant="destructive">
            <AlertTitle>You may still be signed in</AlertTitle>
            <AlertDescription>
              The sign-out wasn&apos;t confirmed. Check the connection, then try
              again before leaving this computer.
            </AlertDescription>
          </Alert>
        ) : null}

        {session ? children(session) : null}

        {isRefused ? (
          <Alert>
            <AlertTitle>No shop access</AlertTitle>
            <AlertDescription>
              This account or session isn&apos;t set up for a shop. Ask the
              owner for access.
            </AlertDescription>
          </Alert>
        ) : null}

        {sessionQuery.isError && !session && !isRefused ? (
          <Alert variant="destructive">
            <AlertTitle>Couldn&apos;t open the shop</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-3">
              <p>
                {toApiError(sessionQuery.error, "Please try again").message}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void sessionQuery.refetch()}
              >
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}

        {sessionQuery.isPending ? <p aria-busy="true">Loading…</p> : null}
      </main>
    </div>
  );
}
