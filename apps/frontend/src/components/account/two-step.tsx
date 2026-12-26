import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { LoadFailure } from "@/components/shop/load-failure";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import type { SecondFactor } from "@/lib/services/api/second-factor/second-factor.api";
import { secondFactorQueryOptions } from "@/lib/services/api/second-factor/second-factor.queries";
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
  const [hasEndedOldPhone, setHasEndedOldPhone] = useState(false);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1 className="text-2xl">Two-step sign-in</h1>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {query.isPending && query.errorUpdateCount === 0 ? (
          <p aria-busy="true">Loading…</p>
        ) : null}

        {!status && query.errorUpdateCount > 0 ? (
          <LoadFailure
            title="Couldn't load this"
            error={query.error}
            isRetrying={query.isFetching}
            onRetry={() => void query.refetch()}
          />
        ) : null}

        {status?.isOn ? (
          <>
            <Alert role="status">
              <AlertTitle>Two-step sign-in is on</AlertTitle>
              <AlertDescription>
                <p>
                  You sign in with your password and a code from your phone. You
                  can also do so outside the shop.
                </p>
                {session?.context === "remote" ? (
                  <p>
                    Are you at a computer that stays in the shop?{" "}
                    <Link to="/computers">Register it</Link>, so that the staff
                    can work on it.
                  </p>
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
            <AlertTitle>Your old phone no longer works</AlertTitle>
            <AlertDescription>
              Set up the new one now, before you leave this page. Otherwise you
              need a new password link for it.
            </AlertDescription>
          </Alert>
        ) : null}

        {status && !status.isOn ? (
          <SetUp setUp={status.setUp} startsFocused={hasEndedOldPhone} />
        ) : null}
      </CardContent>
    </Card>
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
      return <p>Only owners use this. You sign in with your password.</p>;
    case "needs_link":
      return (
        <Alert>
          <AlertTitle>You need a new password link first</AlertTitle>
          <AlertDescription>
            This shows that it is really you, in case someone has seen your
            password. Ask another owner for the link, or whoever runs Laundy for
            you. Choose a new password with it, and set this up within a day.
          </AlertDescription>
        </Alert>
      );
  }
}
