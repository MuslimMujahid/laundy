import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { AccessRefused } from "./access-refused";
import { Page } from "./page";
import { ShopHeader } from "./shop-header";
import { Loading } from "@/components/brand/loading";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useIdleSignOut } from "@/lib/hooks/use-idle-sign-out";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { useLeaveShop } from "@/lib/hooks/use-leave-shop";
import { useStaffLanguage } from "@/lib/hooks/use-staff-language";
import { t, useLanguage } from "@/lib/i18n";
import {
  getErrorStatus,
  isOutcomeUnknown,
  toApiError,
} from "@/lib/services/api/api";
import { useSignOut } from "@/lib/services/api/auth/auth.queries";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import { shopSessionQueryOptions } from "@/lib/services/api/shop/shop.queries";

/** Notices a session that ended while nobody asked for anything. */
const RECHECK_EVERY_MS = 60_000;

type ShopLayoutProps = {
  /** Whether phones show the search field above this page. */
  hasSearchRow?: boolean;
  children: (
    session: ShopSession,
    actions: { signOut: () => void },
  ) => ReactNode;
};

/** The frame around every shop page. Renders the page once access is known. */
export function ShopLayout({
  children,
  hasSearchRow = false,
}: ShopLayoutProps) {
  const sessionQuery = useQuery({
    ...shopSessionQueryOptions(),
    refetchInterval: ({ state }) => (state.data ? RECHECK_EVERY_MS : false),
  });

  const [lastRefusal, setLastRefusal] = useState<Error | null>(null);

  const { isLeaving, leave } = useLeaveShop(
    sessionQuery.data?.data.membershipId,
  );

  const isOnline = useIsOnline();
  const signOut = useSignOut();
  const refusal = getRefusal();

  if (refusal !== lastRefusal) {
    setLastRefusal(refusal);
  }

  const isRefused = refusal !== null;
  const session = isRefused ? undefined : sessionQuery.data?.data;
  const language = useStaffLanguage(session);

  // Everything below is rendered again in the other language.
  useLanguage();

  const isOpening = sessionQuery.isPending && !isRefused;

  // Off while leaving, or it would report that someone is still here.
  const idleMinutes = isLeaving ? null : (session?.idleMinutes ?? null);

  const { isWarning } = useIdleSignOut(idleMinutes, () => {
    // The server ends the session too, but later if this computer's clock was
    // set forward. If this gets lost, that is what remains.
    signOut.mutate();
    leave("/sign-in?reason=idle");
  });

  function endSession() {
    signOut.mutate(undefined, {
      onSuccess: () => leave(),
      // Only the reply may be lost. If the session has ended, this gets a
      // 401 and the page is left as usual.
      onError: () => void sessionQuery.refetch(),
    });
  }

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
    return <main className="p-6">{t("Signed out.")}</main>;
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <ShopHeader
        session={session}
        isOpening={isOpening}
        hasSearchRow={hasSearchRow}
        isSigningOut={signOut.isPending}
        onSignOut={endSession}
        isChangingLanguage={language.isChanging}
        onChooseLanguage={language.choose}
      />
      <main className="flex flex-1 flex-col">
        {signOut.isError ? (
          <Alert variant="destructive" className="rounded-none pt-9">
            <AlertTitle>{t("You may still be signed in")}</AlertTitle>
            <AlertDescription>
              {t(
                "The sign-out wasn't confirmed. Check the connection, then try again before leaving this computer.",
              )}
            </AlertDescription>
          </Alert>
        ) : null}

        {language.failure ? (
          <Alert variant="destructive" className="rounded-none pt-9">
            <AlertTitle>{t("The language wasn't changed")}</AlertTitle>
            <AlertDescription>
              {isOutcomeUnknown(language.failure)
                ? t("Check the connection, then try again.")
                : toApiError(language.failure, t("Please try again")).message}
            </AlertDescription>
          </Alert>
        ) : null}

        {session ? children(session, { signOut: endSession }) : null}

        {isRefused ? (
          <Page>
            <AccessRefused error={refusal} />
          </Page>
        ) : null}

        {sessionQuery.isError && !session && !isRefused ? (
          <Page>
            <Alert variant="destructive">
              <AlertTitle>{t("Couldn't open the shop")}</AlertTitle>
              <AlertDescription className="flex flex-col items-start gap-3">
                <p>
                  {
                    toApiError(sessionQuery.error, t("Please try again"))
                      .message
                  }
                </p>
                <Button
                  variant="outline"
                  onClick={() => void sessionQuery.refetch()}
                >
                  {t("Try again")}
                </Button>
              </AlertDescription>
            </Alert>
          </Page>
        ) : null}

        {isOpening ? (
          <Loading isWholePage>
            {isOnline
              ? t("Loading…")
              : t("Disconnected. Waiting for the network…")}
          </Loading>
        ) : null}
      </main>
      {isWarning ? (
        <Alert
          variant="destructive"
          className="fixed inset-x-4 bottom-4 z-30 mx-auto w-auto max-w-155 border-[1.5px] border-destructive shadow-lg"
        >
          <AlertTitle>{t("You will be signed out in a minute")}</AlertTitle>
          <AlertDescription>
            {t(
              "Nobody has used this computer for a while. Press any key or click to stay signed in. Otherwise, what isn't saved is lost.",
            )}
          </AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
