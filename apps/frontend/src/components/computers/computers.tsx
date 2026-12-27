import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Loading } from "@/components/brand/loading";
import { LoadFailure } from "@/components/shop/load-failure";
import { OutcomeUnknown } from "@/components/shop/outcome-unknown";
import { Page, Panel } from "@/components/shop/page";
import { StaleNotice } from "@/components/shop/stale-notice";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  useComputerSave,
  type ComputerSaveState,
} from "@/lib/hooks/use-computer-save";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { t } from "@/lib/i18n";
import { isRefused } from "@/lib/services/api/api";
import { computersQueryOptions } from "@/lib/services/api/computers/computers.queries";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import { ComputerItem } from "./computer-item";
import { RegisterForm } from "./register-form";

type ComputersProps = {
  session: ShopSession;
  onSignOut: () => void;
};

/** Where the owner decides which computers stand in the shop. */
export function Computers({
  session: { membershipId, computerName, shop },
  onSignOut,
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

  const outcome = (
    <Outcome state={state} onCheckAgain={checkAgain} onSignOut={onSignOut} />
  );

  return (
    <section
      ref={contentRef}
      aria-label={t("Computers")}
      tabIndex={-1}
      className="focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      {...focusHandlers}
    >
      <Page>
        <h1 className="text-2xl font-bold lg:text-3xl">{t("Computers")}</h1>

        {removedId === null ? outcome : null}

        {computerName === null && !isRegistered ? (
          <Panel className="lg:p-8">
            <RegisterForm blockedReason={blockedReason} onSubmit={register} />
          </Panel>
        ) : null}

        {!computers && !hasFailed && isOnline ? (
          <Loading>{t("Loading computers…")}</Loading>
        ) : null}

        {computers && (!isOnline || query.isError) ? (
          <StaleNotice
            confirmedAt={query.dataUpdatedAt}
            timeZone={shop.timeZone}
          />
        ) : null}

        {hasFailed || (!computers && !isOnline) ? (
          <LoadFailure
            title={t("Couldn't load the computers")}
            error={query.error}
            isRetrying={query.isFetching}
            onRetry={() => void query.refetch()}
          />
        ) : null}

        {computers?.length === 0 ? (
          <p>
            {t(
              "No computer is registered yet, so nobody can work in the shop.",
            )}
          </p>
        ) : null}

        {computers && computers.length > 0 ? (
          <ul className="divide-y soft-card px-4 py-2 lg:px-8 lg:py-3">
            {computers.map((computer) => (
              <ComputerItem
                key={computer.id}
                computer={computer}
                timeZone={shop.timeZone}
                isConfirming={confirmingId === computer.id}
                blockedReason={blockedReason}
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

        {computerName !== null ? (
          <p className="text-muted-foreground">
            {t(
              "You are using {computer}. To add another computer, sign in on it with your password and a code, and open this page there.",
              { computer: computerName },
            )}
          </p>
        ) : null}
      </Page>
    </section>
  );
}

type OutcomeProps = {
  state: ComputerSaveState;
  onCheckAgain: () => void;
  onSignOut: () => void;
};

function Outcome({ state, onCheckAgain, onSignOut }: OutcomeProps) {
  switch (state.step) {
    case "unknown":
      return (
        <OutcomeUnknown
          title={t("Outcome unknown")}
          isChecking={state.isChecking}
          onCheckAgain={onCheckAgain}
        >
          {t(
            "This may or may not have been saved. Checking again sends the same request once more. It can only count once.",
          )}
        </OutcomeUnknown>
      );
    case "refused":
      return (
        <Alert variant="destructive">
          <AlertTitle>{t("Nothing was changed")}</AlertTitle>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      );
    case "saved":
      return state.result.removedAt ? (
        <Alert role="status" variant="success">
          <AlertTitle>
            {t("{name} was removed", { name: state.result.name })}
          </AlertTitle>
          <AlertDescription>
            {t("Nobody can work on it any more.")}
          </AlertDescription>
        </Alert>
      ) : (
        <Alert role="status" variant="success">
          <AlertTitle>
            {t("{name} is registered", { name: state.result.name })}
          </AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            <p>
              {t(
                "Sign out now. Whoever signs in on this computer from now on works at the shop.",
              )}
            </p>
            <Button variant="outline" onClick={onSignOut}>
              {t("Sign out")}
            </Button>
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
    return t("Saving…");
  }

  if (step === "unknown") {
    return t("You can make other changes once the last one has been checked.");
  }

  return isOnline
    ? null
    : t("Disconnected. Nothing can be changed until the connection is back.");
}
