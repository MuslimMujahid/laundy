import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { LoadFailure } from "@/components/shop/load-failure";
import { OutcomeUnknown } from "@/components/shop/outcome-unknown";
import { StaleNotice } from "@/components/shop/stale-notice";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  useComputerSave,
  type ComputerSaveState,
} from "@/lib/hooks/use-computer-save";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { isRefused } from "@/lib/services/api/api";
import { computersQueryOptions } from "@/lib/services/api/computers/computers.queries";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import { ComputerItem } from "./computer-item";
import { RegisterForm } from "./register-form";

const BLOCKED_REASON_ID = "computers-blocked-reason";

type ComputersProps = {
  session: ShopSession;
};

/** Where the owner decides which computers stand in the shop. */
export function Computers({
  session: { membershipId, computerName, shop },
}: ComputersProps) {
  const query = useQuery(computersQueryOptions());
  const isOnline = useIsOnline();
  const contentRef = useRef<HTMLElement>(null);
  const focusHandlers = useFocusRecovery(contentRef);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const { state, register, remove, checkAgain, clear } =
    useComputerSave(membershipId);

  // An answer such as 403 replaces the list shown before.
  const computers = isRefused(query.error) ? undefined : query.data?.data;
  // While a first load is retried, the query forgets that it ever failed.
  const hasFailed = !computers && query.errorUpdateCount > 0;
  const blockedReason = getBlockedReason(state, isOnline);

  const removedId =
    state.step !== "idle" && "computerId" in state.request
      ? state.request.computerId
      : null;

  const isRegistered = state.step === "saved" && removedId === null;
  const outcome = <Outcome state={state} onCheckAgain={checkAgain} />;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1 className="text-2xl">Computers</h1>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <section
          ref={contentRef}
          aria-label="Computers"
          tabIndex={-1}
          className="flex flex-col gap-6 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:ring-offset-8"
          {...focusHandlers}
        >
          <p
            id={BLOCKED_REASON_ID}
            role="status"
            className="text-sm text-muted-foreground empty:hidden"
          >
            {blockedReason}
          </p>

          {computerName !== null ? (
            <p>
              You are using {computerName}. To add another computer, sign in on
              it with your password and a code, and open this page there.
            </p>
          ) : null}

          {computerName === null && !isRegistered ? (
            <RegisterForm
              blockedReason={blockedReason}
              blockedReasonId={BLOCKED_REASON_ID}
              onSubmit={register}
            />
          ) : null}

          {removedId === null ? outcome : null}

          {!computers && !hasFailed && isOnline ? (
            <p aria-busy="true">Loading computers…</p>
          ) : null}

          {computers && (!isOnline || query.isError) ? (
            <StaleNotice
              confirmedAt={query.dataUpdatedAt}
              timeZone={shop.timeZone}
            />
          ) : null}

          {hasFailed || (!computers && !isOnline) ? (
            <LoadFailure
              title="Couldn't load the computers"
              error={query.error}
              isRetrying={query.isFetching}
              onRetry={() => void query.refetch()}
            />
          ) : null}

          {computers?.length === 0 ? (
            <p>
              No computer is registered yet, so nobody can work in the shop.
            </p>
          ) : null}

          {computers && computers.length > 0 ? (
            <ul className="flex flex-col divide-y">
              {computers.map((computer) => (
                <ComputerItem
                  key={computer.id}
                  computer={computer}
                  timeZone={shop.timeZone}
                  isConfirming={confirmingId === computer.id}
                  blockedReason={blockedReason}
                  blockedReasonId={BLOCKED_REASON_ID}
                  outcome={removedId === computer.id ? outcome : null}
                  onConfirm={(isConfirming) => {
                    clear();
                    setConfirmingId(isConfirming ? computer.id : null);
                  }}
                  onRemove={() => void remove(computer.id)}
                />
              ))}
            </ul>
          ) : null}
        </section>
      </CardContent>
    </Card>
  );
}

type OutcomeProps = {
  state: ComputerSaveState;
  onCheckAgain: () => void;
};

function Outcome({ state, onCheckAgain }: OutcomeProps) {
  switch (state.step) {
    case "unknown":
      return (
        <OutcomeUnknown
          title="Outcome unknown"
          isChecking={state.isChecking}
          onCheckAgain={onCheckAgain}
        >
          This may or may not have been saved. Checking again sends the same
          request once more. It can only count once.
        </OutcomeUnknown>
      );
    case "refused":
      return (
        <Alert variant="destructive">
          <AlertTitle>Nothing was changed</AlertTitle>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      );
    case "saved":
      return state.result.removedAt ? (
        <Alert role="status">
          <AlertTitle>{state.result.name} was removed</AlertTitle>
          <AlertDescription>Nobody can work on it any more.</AlertDescription>
        </Alert>
      ) : (
        <Alert role="status">
          <AlertTitle>{state.result.name} is registered</AlertTitle>
          <AlertDescription>
            Sign out now. Whoever signs in on this computer from now on works at
            the shop.
          </AlertDescription>
        </Alert>
      );
    default:
      return null;
  }
}

function getBlockedReason(
  { step }: ComputerSaveState,
  isOnline: boolean,
): string | null {
  if (step === "saving") {
    return "Saving…";
  }

  if (step === "unknown") {
    return "You can make other changes once the last one has been checked.";
  }

  return isOnline
    ? null
    : "Disconnected. Nothing can be changed until the connection is back.";
}
