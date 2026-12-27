import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { Loading } from "@/components/brand/loading";
import { OutcomeUnknown } from "@/components/shop/outcome-unknown";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  changesTotal,
  useIntake,
  type IntakeNotice as Notice,
  type IntakeState,
} from "@/lib/hooks/use-intake";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { t } from "@/lib/i18n";
import { toApiError } from "@/lib/services/api/api";
import type { Pickup } from "@/lib/services/api/pickups/pickups.api";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import { currentRatesQueryOptions } from "@/lib/services/api/shop/shop.queries";
import { PickupOver } from "@/components/pickups/pickup-over";
import { IntakeForm } from "./intake-form";
import { IntakeNotice } from "./intake-notice";
import { PendingActionsNotice } from "./pending-actions-notice";
import { SavedTicket } from "./saved-ticket";

function getBlockedReason(
  state: IntakeState,
  isOnline: boolean,
  isRefreshingRates: boolean,
  isPickupOver: boolean,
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

  if (isPickupOver) {
    return t("This request is over, so it can't become an order here.");
  }

  if (!isOnline) {
    return t(
      "Disconnected. Nothing can be saved until the connection is back.",
    );
  }

  return isRefreshingRates ? t("Loading the new rates…") : null;
}

type IntakeProps = Pick<ShopSession, "shop" | "membershipId"> & {
  /** The request that the laundry was fetched for. */
  pickup?: Pickup;
};

export function Intake({ shop, membershipId, pickup }: IntakeProps) {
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
  const navigate = useNavigate();

  const isPickupOver =
    state.step === "editing" &&
    (state.notice?.kind === "pickup-over" ||
      (pickup?.endedAt ?? null) !== null);

  const notice: Notice | null = isPickupOver
    ? { kind: "pickup-over" }
    : state.step === "editing"
      ? state.notice
      : null;

  // One that was over before anyone typed here needs no form.
  const [wasOver] = useState(isPickupOver);

  if (state.step === "saved") {
    return (
      <SavedTicket
        savedTicket={state.ticket}
        confirmedAt={state.confirmedAt}
        shop={shop}
        printsAtOnce={printsPapers}
        onNewTicket={() => {
          startNewTicket();

          // The next order has nothing to do with this request.
          if (pickup) {
            void navigate({ to: "/" });

            return;
          }

          setDraftNumber((number) => number + 1);
          setHasDraft(true);
          void ratesQuery.refetch();
        }}
      />
    );
  }

  if (pickup && isPickupOver && (wasOver || !hasDraft)) {
    return <PickupOver pickup={pickup} />;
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
  } else if (notice) {
    status = <IntakeNotice notice={notice} onStartNewTicket={startNewTicket} />;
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
          pickup={pickup ?? null}
          // Beside the Save button that staff just pressed. Shown at the top
          // of the page it would be out of view.
          status={hasDraft ? status : null}
          blockedReason={getBlockedReason(
            state,
            isOnline,
            ratesQuery.isFetching,
            isPickupOver,
          )}
          mustConfirmTotal={
            state.step === "editing" && changesTotal(state.notice)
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
