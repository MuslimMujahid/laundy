import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { TicketLookup } from "@/components/tickets/ticket-lookup";
import { AccessRefused } from "./access-refused";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useIdleSignOut } from "@/lib/hooks/use-idle-sign-out";
import { useLeaveShop } from "@/lib/hooks/use-leave-shop";
import { getErrorStatus, toApiError } from "@/lib/services/api/api";
import { useSignOut } from "@/lib/services/api/auth/auth.queries";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import { shopSessionQueryOptions } from "@/lib/services/api/shop/shop.queries";

/** Notices a session that ended while nobody asked for anything. */
const RECHECK_EVERY_MS = 60_000;

const NAV_LINK = "text-sm font-medium underline-offset-4 hover:underline";

type ShopLayoutProps = {
  children: (session: ShopSession) => ReactNode;
};

/** The frame around every shop page. Renders the page once access is known. */
export function ShopLayout({ children }: ShopLayoutProps) {
  const sessionQuery = useQuery({
    ...shopSessionQueryOptions(),
    refetchInterval: ({ state }) => (state.data ? RECHECK_EVERY_MS : false),
  });

  const [lastRefusal, setLastRefusal] = useState<Error | null>(null);

  const { isLeaving, leave } = useLeaveShop(
    sessionQuery.data?.data.membershipId,
  );

  const signOut = useSignOut();
  const refusal = getRefusal();

  if (refusal !== lastRefusal) {
    setLastRefusal(refusal);
  }

  const isRefused = refusal !== null;
  const session = isRefused ? undefined : sessionQuery.data?.data;

  // Off while leaving, or it would report that someone is still here.
  const idleMinutes = isLeaving ? null : (session?.idleMinutes ?? null);

  const { isWarning } = useIdleSignOut(idleMinutes, () => {
    // The server ends the session too, but later if this computer's clock was
    // set forward. If this gets lost, that is what remains.
    signOut.mutate();
    leave("/sign-in?reason=idle");
  });

  /**
   * Asking again forgets a refusal, and may not get an answer. Without this,
   * what an owner is setting up would disappear when they switch to another
   * window for their authenticator app.
   */
  function getRefusal(): Error | null {
    if (getErrorStatus(sessionQuery.error) === 403) {
      return sessionQuery.error;
    }

    return sessionQuery.isSuccess ? null : lastRefusal;
  }

  // Renders nothing from the shop until the sign-in page has loaded.
  if (isLeaving) {
    return <main className="p-6">Signed out.</main>;
  }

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
          {session?.context === "remote" ? (
            <Link to="/" className={NAV_LINK}>
              Overview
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
              <Link to="/computers" className={NAV_LINK}>
                Computers
              </Link>
              <Link to="/two-step" className={NAV_LINK}>
                {session.secondFactor
                  ? "Two-step sign-in"
                  : "Set up two-step sign-in"}
              </Link>
            </>
          ) : null}
          {session?.context === "shop" ? <TicketLookup /> : null}
          <Button
            variant="ghost"
            disabled={signOut.isPending}
            onClick={() =>
              signOut.mutate(undefined, {
                onSuccess: () => leave(),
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

        {isRefused ? <AccessRefused error={refusal} /> : null}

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

        {sessionQuery.isPending && !isRefused ? (
          <p aria-busy="true">Loading…</p>
        ) : null}
      </main>
      {isWarning ? (
        <Alert
          variant="destructive"
          className="fixed inset-x-4 bottom-4 mx-auto w-auto max-w-lg shadow-lg"
        >
          <AlertTitle>You will be signed out in a minute</AlertTitle>
          <AlertDescription>
            Nobody has used this computer for a while. Press any key or click to
            stay signed in. Otherwise, what isn&apos;t saved is lost.
          </AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
