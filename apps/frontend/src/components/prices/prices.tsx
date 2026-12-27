import { useQuery } from "@tanstack/react-query";
import { useRef, type ReactNode } from "react";
import { Loading } from "@/components/brand/loading";
import { LoadFailure } from "@/components/shop/load-failure";
import { OutcomeUnknown } from "@/components/shop/outcome-unknown";
import { Page } from "@/components/shop/page";
import { StaleNotice } from "@/components/shop/stale-notice";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { usePriceSave, type PriceSaveState } from "@/lib/hooks/use-price-save";
import { t } from "@/lib/i18n";
import { isRefused } from "@/lib/services/api/api";
import type { PriceList } from "@/lib/services/api/shop/shop.api";
import { priceListQueryOptions } from "@/lib/services/api/shop/shop.queries";
import { formatShopTime } from "@/lib/utils/shop-time";
import { PriceForm } from "./price-form";
import { PricesNav } from "./prices-nav";

type PricesProps = {
  membershipId: string;
  timeZone: string;
};

/** Where the owner sees and sets what each service costs. */
export function Prices({ membershipId, timeZone }: PricesProps) {
  const priceQuery = useQuery(priceListQueryOptions());
  const isOnline = useIsOnline();
  const contentRef = useRef<HTMLElement>(null);
  const focusHandlers = useFocusRecovery(contentRef);
  const { state, save, checkAgain, clear } = usePriceSave(membershipId);

  // An answer such as 403 replaces the prices shown before.
  const list = isRefused(priceQuery.error) ? undefined : priceQuery.data?.data;
  // While a first load is retried, the query forgets that it ever failed.
  const hasFailed = !list && priceQuery.errorUpdateCount > 0;

  const isStale = list !== undefined && (!isOnline || priceQuery.isError);

  return (
    <section
      ref={contentRef}
      aria-label={t("Prices")}
      tabIndex={-1}
      className="focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      {...focusHandlers}
    >
      <Page className="max-w-360">
        <h1 className="text-2xl font-bold lg:text-3xl">{t("Prices")}</h1>
        <PricesNav current="/prices" />
        {isStale ? (
          <StaleNotice
            confirmedAt={priceQuery.dataUpdatedAt}
            timeZone={timeZone}
          />
        ) : null}

        {list ? (
          <PriceForm
            list={list}
            header={<SetBy list={list} timeZone={timeZone} />}
            status={<SaveOutcome state={state} onCheckAgain={checkAgain} />}
            blockedReason={getBlockedReason(state, isOnline)}
            isLocked={state.step === "saving" || state.step === "unknown"}
            isSaved={state.step === "saved"}
            onEdit={clear}
            onSubmit={save}
          />
        ) : null}

        {!list && (hasFailed || !isOnline) ? (
          <LoadFailure
            title={t("Couldn't load the prices")}
            error={priceQuery.error}
            isRetrying={priceQuery.isFetching}
            onRetry={() => void priceQuery.refetch()}
          />
        ) : null}

        {!list && !hasFailed && isOnline ? (
          <Loading>{t("Loading prices…")}</Loading>
        ) : null}
      </Page>
    </section>
  );
}

function getBlockedReason(
  { step }: PriceSaveState,
  isOnline: boolean,
): string | null {
  if (step === "saving") {
    return t("Saving…");
  }

  if (step === "unknown") {
    return t("You can save again once the last save has been checked.");
  }

  return isOnline
    ? null
    : t("Disconnected. Nothing can be saved until the connection is back.");
}

function SetBy({
  list: { setAt, staffName },
  timeZone,
}: {
  list: PriceList;
  timeZone: string;
}) {
  if (!setAt) {
    return null;
  }

  const time = formatShopTime(setAt, timeZone);

  return (
    <p className="text-muted-foreground">
      {staffName
        ? t("Set by {name}, {time}.", { name: staffName, time })
        : t("Set when the shop was set up, {time}.", { time })}
    </p>
  );
}

function SaveOutcome({
  state,
  onCheckAgain,
}: {
  state: PriceSaveState;
  onCheckAgain: () => void;
}): ReactNode {
  switch (state.step) {
    case "unknown":
      return (
        <OutcomeUnknown
          title={t("Outcome unknown")}
          isChecking={state.isChecking}
          onCheckAgain={onCheckAgain}
        >
          {t(
            "The new prices may or may not have been saved. Checking again sends the same change once more. It can only count once.",
          )}
        </OutcomeUnknown>
      );
    case "refused":
      return (
        <Alert variant="destructive">
          <AlertTitle>{t("The prices were not saved")}</AlertTitle>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      );

    case "saved": {
      // Other prices came after these before the reply did.
      const isReplaced =
        state.result.version !== state.request.expectedVersion + 1;

      return (
        <Alert role="status" variant={isReplaced ? "default" : "success"}>
          <AlertTitle>
            {isReplaced
              ? t("Your prices were saved, but no longer count")
              : t("Prices saved")}
          </AlertTitle>
          <AlertDescription>
            {isReplaced
              ? t(
                  "The prices were changed again after that. New orders use the ones shown here.",
                )
              : t("New orders use them from now on.")}
          </AlertDescription>
        </Alert>
      );
    }

    default:
      return null;
  }
}
