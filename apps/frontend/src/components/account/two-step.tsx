import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Loading } from "@/components/brand/loading";
import { LoadFailure } from "@/components/shop/load-failure";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import type { SecondFactor } from "@/lib/services/api/second-factor/second-factor.api";
import { secondFactorQueryOptions } from "@/lib/services/api/second-factor/second-factor.queries";
import { cn } from "@/lib/utils/cn";
import { NewPhone } from "./new-phone";
import { SetUpTwoStep } from "./set-up-two-step";

type TwoStepProps = {
  /** Null for an owner who has no access here without it. */
  session: ShopSession | null;
};

/** Where owners set up signing in with a code from their phone. */
export function TwoStep({ session }: TwoStepProps) {
  const query = useQuery(secondFactorQueryOptions());
  const status = query.data?.data;
  const isRemote = session?.context === "remote";
  const [hasEndedOldPhone, setHasEndedOldPhone] = useState(false);

  return (
    <>
      <h1 className="text-2xl font-bold lg:text-3xl">
        {t("Two-step sign-in")}
      </h1>
      {query.isPending && query.errorUpdateCount === 0 ? (
        <Loading>{t("Loading…")}</Loading>
      ) : null}

      {!status && query.errorUpdateCount > 0 ? (
        <LoadFailure
          title={t("Couldn't load this")}
          error={query.error}
          isRetrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      ) : null}

      {status?.isOn ? (
        <>
          <Alert role="status" variant="success">
            <AlertTitle>{t("Two-step sign-in is on")}</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-3">
              <p>
                {t(
                  "You sign in with your password and a code from your phone. You can also do so outside the shop.",
                )}
                {isRemote
                  ? " " +
                    t(
                      "Are you at a computer that stays in the shop? Register it, so that the staff can work on it.",
                    )
                  : null}
              </p>
              {isRemote ? (
                <Link
                  to="/settings/computers"
                  data-slot="button"
                  className={cn(buttonVariants({ variant: "outline" }))}
                >
                  {t("Register this computer")}
                </Link>
              ) : null}
            </AlertDescription>
          </Alert>
          {session?.secondFactor ? (
            <NewPhone
              membershipId={session.membershipId}
              onEnded={() => setHasEndedOldPhone(true)}
            />
          ) : null}
        </>
      ) : null}

      {status && !status.isOn && hasEndedOldPhone ? (
        <Alert role="status">
          <AlertTitle>{t("Your old phone no longer works")}</AlertTitle>
          <AlertDescription>
            {t(
              "Set up the new one now, before you leave this page. Otherwise you need a new password link for it.",
            )}
          </AlertDescription>
        </Alert>
      ) : null}

      {status && !status.isOn ? (
        <SetUp setUp={status.setUp} startsFocused={hasEndedOldPhone} />
      ) : null}
    </>
  );
}

type SetUpProps = {
  setUp: SecondFactor["setUp"];
  startsFocused: boolean;
};

function SetUp({ setUp, startsFocused }: SetUpProps) {
  switch (setUp) {
    case "allowed":
      return (
        <SetUpTwoStep
          startsFocused={startsFocused}
          // A new page, because this one now belongs to a new session.
          onDone={() => window.location.replace("/two-step")}
        />
      );
    case "not_owner":
      return (
        <p>{t("Only owners use this. You sign in with your password.")}</p>
      );
    case "needs_link":
      return (
        <Alert>
          <AlertTitle>{t("You need a new password link first")}</AlertTitle>
          <AlertDescription>
            {t(
              "This shows that it is really you, in case someone has seen your password. Ask another owner for the link, or whoever runs Laundy for you. Choose a new password with it, and set this up within a day.",
            )}
          </AlertDescription>
        </Alert>
      );
  }
}
