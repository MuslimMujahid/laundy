import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Loading } from "@/components/brand/loading";
import { PricesNav } from "@/components/prices/prices-nav";
import { LoadFailure } from "@/components/shop/load-failure";
import { OutcomeUnknown } from "@/components/shop/outcome-unknown";
import { Page, Panel } from "@/components/shop/page";
import { StaleNotice } from "@/components/shop/stale-notice";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { usePromoSave, type PromoSaveState } from "@/lib/hooks/use-promo-save";
import { t } from "@/lib/i18n";
import { isRefused } from "@/lib/services/api/api";
import type { OwnedPromo } from "@/lib/services/api/promos/promos.api";
import { promosQueryOptions } from "@/lib/services/api/promos/promos.queries";
import { PromoForm } from "./promo-form";
import { PromoItem } from "./promo-item";

type PromosProps = { membershipId: string; timeZone: string };

/** Where the owner decides which discounts staff can give. */
export function Promos({ membershipId, timeZone }: PromosProps) {
  const query = useQuery(promosQueryOptions(membershipId));
  const isOnline = useIsOnline();
  const contentRef = useRef<HTMLElement>(null);
  const focusHandlers = useFocusRecovery(contentRef);
  const [isAdding, setIsAdding] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const { state, create, end, checkAgain, clear } = usePromoSave(membershipId);

  // An answer such as 403 replaces the list shown before.
  const promos = isRefused(query.error) ? undefined : query.data?.data;
  // While a first load is retried, the query forgets that it ever failed.
  const hasFailed = !promos && query.errorUpdateCount > 0;
  const blockedReason = getBlockedReason(state, isOnline);

  const endedId =
    state.step !== "idle" && "promoId" in state.request
      ? state.request.promoId
      : null;

  const isCreated = state.step === "saved" && endedId === null;
  const outcome = <Outcome state={state} onCheckAgain={checkAgain} />;

  const open = promos?.filter((promo) => promo.state !== "over") ?? [];
  const over = promos?.filter((promo) => promo.state === "over") ?? [];

  const toItem = (promo: OwnedPromo) => (
    <PromoItem
      key={promo.id}
      promo={promo}
      timeZone={timeZone}
      isConfirming={confirmingId === promo.id}
      blockedReason={blockedReason}
      outcome={endedId === promo.id ? outcome : null}
      onConfirm={(isConfirming) => {
        clear();
        setConfirmingId(isConfirming ? promo.id : null);
      }}
      onEnd={() => void end(promo.id)}
    />
  );

  return (
    <section
      ref={contentRef}
      aria-label={t("Promos")}
      tabIndex={-1}
      className="focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      {...focusHandlers}
    >
      <Page>
        <h1 className="text-2xl font-bold lg:text-3xl">{t("Prices")}</h1>
        <PricesNav current="/prices/promos" />

        {isCreated ? outcome : null}

        {isAdding && !isCreated ? (
          <Panel className="lg:p-8">
            <PromoForm
              timeZone={timeZone}
              blockedReason={blockedReason}
              onCancel={() => {
                clear();
                setIsAdding(false);
              }}
              onSubmit={create}
            />
            {/* The form is long, so it goes beside the button. */}
            {endedId === null ? outcome : null}
          </Panel>
        ) : (
          <Button
            className="self-start"
            onClick={() => {
              clear();
              setConfirmingId(null);
              setIsAdding(true);
            }}
          >
            {t("New promo")}
          </Button>
        )}

        {!promos && !hasFailed && isOnline ? (
          <Loading>{t("Loading promos…")}</Loading>
        ) : null}

        {promos && (!isOnline || query.isError) ? (
          <StaleNotice confirmedAt={query.dataUpdatedAt} timeZone={timeZone} />
        ) : null}

        {hasFailed || (!promos && !isOnline) ? (
          <LoadFailure
            title={t("Couldn't load the promos")}
            error={query.error}
            isRetrying={query.isFetching}
            onRetry={() => void query.refetch()}
          />
        ) : null}

        {promos && open.length === 0 ? (
          <p>
            {t(
              "There is no promo now, so every order costs what its services cost.",
            )}
          </p>
        ) : null}

        {open.length > 0 ? (
          <ul
            aria-label={t("Promos")}
            className="divide-y soft-card px-4 py-2 lg:px-8 lg:py-3"
          >
            {open.map(toItem)}
          </ul>
        ) : null}

        {over.length > 0 ? (
          <>
            <h2 className="mt-3 text-xl font-bold">{t("Over")}</h2>
            <ul
              aria-label={t("Promos that are over")}
              className="divide-y soft-card px-4 py-2 lg:px-8 lg:py-3"
            >
              {over.map(toItem)}
            </ul>
          </>
        ) : null}
      </Page>
    </section>
  );
}

type OutcomeProps = { state: PromoSaveState; onCheckAgain: () => void };

function Outcome({ state, onCheckAgain }: OutcomeProps) {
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

    case "saved": {
      const { name, state: now } = state.result;

      return (
        <Alert role="status" variant="success">
          <AlertTitle>
            {now === "over"
              ? t("{name} has ended", { name })
              : t("{name} was created", { name })}
          </AlertTitle>
          <AlertDescription>
            {now === "over"
              ? t("New orders can't get it any more.")
              : now === "planned"
                ? t("Staff can choose it from its first day.")
                : t("Staff can choose it for new orders from now on.")}
          </AlertDescription>
        </Alert>
      );
    }

    default:
      return null;
  }
}

function getBlockedReason(
  { step }: PromoSaveState,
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
