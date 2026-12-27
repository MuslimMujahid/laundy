import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Loading } from "@/components/brand/loading";
import { OutcomeUnknown } from "@/components/shop/outcome-unknown";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useIntake, type IntakeState } from "@/lib/hooks/use-intake";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { t } from "@/lib/i18n";
import { toApiError } from "@/lib/services/api/api";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import { currentRatesQueryOptions } from "@/lib/services/api/shop/shop.queries";
import { IntakeForm } from "./intake-form";
import { IntakeNotice } from "./intake-notice";
import { PendingActionsNotice } from "./pending-actions-notice";
import { SavedTicket } from "./saved-ticket";

function getBlockedReason(
  state: IntakeState,
  isOnline: boolean,
  isRefreshingRates: boolean,
): string | null {
  if (state.step === "saving") {
    return t("Saving…");
  }

  if (state.step === "unknown") {
    return t("You can save again once the last save has been checked.");
  }

  if (state.step === "editing" && state.notice?.kind === "different-ticket") {
    return t("Compare this with the earlier ticket before saving.");
  }

  if (!isOnline) {
    return t(
      "Disconnected. Nothing can be saved until the connection is back.",
    );
  }

  return isRefreshingRates ? t("Loading the new rates…") : null;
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
  // Also after a lost reply. After a reload, nobody here has just asked for it.
  const [printsPapers, setPrintsPapers] = useState(false);

  if (state.step === "saved") {
    return (
      <SavedTicket
        savedTicket={state.ticket}
        confirmedAt={state.confirmedAt}
        shop={shop}
        printsAtOnce={printsPapers}
        onNewTicket={() => {
          startNewTicket();
          setDraftNumber((number) => number + 1);
          setHasDraft(true);
          void ratesQuery.refetch();
        }}
      />
    );
  }

  const showForm = hasDraft || state.step === "editing";
  let status: ReactNode = null;

  if (state.step === "unknown") {
    status = (
      <OutcomeUnknown
        title={t("Outcome unknown")}
        isChecking={state.isChecking}
        onCheckAgain={checkAgain}
      >
        {t(
          "The last ticket may or may not have been saved, together with its payment. Don't write it again, and don't ask for the money again, until this has been checked.",
        )}
      </OutcomeUnknown>
    );
  } else if (state.step === "editing" && state.notice) {
    status = (
      <IntakeNotice notice={state.notice} onStartNewTicket={startNewTicket} />
    );
  }

  const rates = showForm ? ratesQuery.data?.data : undefined;

  return (
    <div className="mx-auto flex w-full max-w-360 flex-1 flex-col bg-card lg:gap-5 lg:bg-transparent lg:px-12 lg:py-10">
      <PendingActionsNotice shopId={shop.id} />

      {ratesQuery.isError ? (
        <Alert variant="destructive" className="rounded-none lg:rounded-lg">
          <AlertTitle>{t("Couldn't load the rates")}</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            <p>{toApiError(ratesQuery.error, t("Please try again")).message}</p>
            <Button
              variant="outline"
              disabled={ratesQuery.isFetching}
              onClick={() => void ratesQuery.refetch()}
            >
              {t("Try again")}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {hasDraft ? null : status}

      {rates ? (
        <IntakeForm
          key={draftNumber}
          rates={rates}
          shop={shop}
          membershipId={membershipId}
          // Beside the Save button that staff just pressed. Shown at the top
          // of the page it would be out of view.
          status={hasDraft ? status : null}
          blockedReason={getBlockedReason(
            state,
            isOnline,
            ratesQuery.isFetching,
          )}
          mustConfirmTotal={
            state.step === "editing" &&
            (state.notice?.kind === "rates-changed" ||
              state.notice?.kind === "promo-over")
          }
          onSubmit={async (variables, prints) => {
            setHasDraft(true);
            setPrintsPapers(prints);
            await save(variables, () => ratesQuery.refetch());
          }}
        />
      ) : (
        <div className="flex flex-col gap-4 px-4 pt-9 pb-6 lg:soft-card lg:p-10">
          <h1 className="text-2xl font-bold lg:text-3xl">{t("New ticket")}</h1>
          {showForm && ratesQuery.isPending ? (
            <Loading>{t("Loading rates…")}</Loading>
          ) : null}
        </div>
      )}
    </div>
  );
}
