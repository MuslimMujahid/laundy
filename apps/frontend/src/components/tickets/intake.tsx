import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useIntake, type IntakeState } from "@/lib/hooks/use-intake";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { toApiError } from "@/lib/services/api/api";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import { currentRatesQueryOptions } from "@/lib/services/api/shop/shop.queries";
import { IntakeForm } from "./intake-form";
import { IntakeNotice } from "./intake-notice";
import { StaleTicketNotice } from "./stale-ticket-notice";
import { TicketDetails } from "./ticket-details";

function getBlockedReason(
  state: IntakeState,
  isOnline: boolean,
  isRefreshingRates: boolean,
): string | null {
  if (state.step === "saving") {
    return "Saving…";
  }

  if (state.step === "unknown") {
    return "You can save again once the last save has been checked.";
  }

  if (state.step === "editing" && state.notice?.kind === "different-ticket") {
    return "Compare this with the earlier ticket before saving.";
  }

  if (!isOnline) {
    return "Disconnected. Nothing can be saved until the connection is back.";
  }

  return isRefreshingRates ? "Loading the new rates…" : null;
}

type IntakeProps = Pick<ShopSession, "shop" | "membershipId">;

export function Intake({ shop, membershipId }: IntakeProps) {
  const { state, save, checkAgain, startNewTicket } = useIntake(
    shop.id,
    membershipId,
  );

  const ratesQuery = useQuery(currentRatesQueryOptions());
  const isOnline = useIsOnline();
  // After a reload there are no entries to keep, so no form is shown until the
  // earlier save has been checked.
  const [hasDraft, setHasDraft] = useState(state.step === "editing");
  const [draftNumber, setDraftNumber] = useState(1);

  if (state.step === "saved") {
    return (
      <Card>
        <CardHeader>
          <CardTitle role="status">
            <h1 className="text-2xl">Saved as {state.ticket.reference}</h1>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {isOnline ? null : (
            <StaleTicketNotice
              confirmedAt={state.confirmedAt}
              timeZone={state.ticket.timeZone}
            />
          )}
          <TicketDetails ticket={state.ticket} />
        </CardContent>
        <CardFooter>
          <Button
            autoFocus
            onClick={() => {
              startNewTicket();
              setDraftNumber((number) => number + 1);
              setHasDraft(true);
              void ratesQuery.refetch();
            }}
          >
            New ticket
          </Button>
        </CardFooter>
      </Card>
    );
  }

  const showForm = hasDraft || state.step === "editing";
  let status: ReactNode = null;

  if (state.step === "unknown") {
    status = (
      <Alert variant="destructive">
        <AlertTitle>Outcome unknown</AlertTitle>
        <AlertDescription className="flex flex-col items-start gap-3">
          <p>
            The last ticket may or may not have been saved. Don&apos;t write it
            again until this has been checked.
          </p>
          <Button
            variant="outline"
            size="sm"
            // Keeps keyboard focus here if the check fails.
            focusableWhenDisabled
            disabled={state.isChecking}
            onClick={checkAgain}
          >
            {state.isChecking ? "Checking…" : "Check again"}
          </Button>
        </AlertDescription>
      </Alert>
    );
  } else if (state.step === "editing" && state.notice) {
    status = (
      <IntakeNotice notice={state.notice} onStartNewTicket={startNewTicket} />
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1 className="text-2xl">New ticket</h1>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {hasDraft ? null : status}

        {ratesQuery.isError ? (
          <Alert variant="destructive">
            <AlertTitle>Couldn&apos;t load the rates</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-3">
              <p>{toApiError(ratesQuery.error, "Please try again").message}</p>
              <Button
                variant="outline"
                size="sm"
                disabled={ratesQuery.isFetching}
                onClick={() => void ratesQuery.refetch()}
              >
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}

        {showForm && ratesQuery.isPending ? (
          <p aria-busy="true">Loading rates…</p>
        ) : null}

        {showForm && ratesQuery.data ? (
          <IntakeForm
            key={draftNumber}
            rates={ratesQuery.data.data}
            timeZone={shop.timeZone}
            // Beside the Save button that staff just pressed. Shown at the top
            // of the page it would be out of view.
            status={hasDraft ? status : null}
            blockedReason={getBlockedReason(
              state,
              isOnline,
              ratesQuery.isFetching,
            )}
            mustConfirmTotal={
              state.step === "editing" && state.notice?.kind === "rates-changed"
            }
            onSubmit={async (variables) => {
              setHasDraft(true);
              await save(variables, () => ratesQuery.refetch());
            }}
          />
        ) : null}
      </CardContent>
    </Card>
  );
}
