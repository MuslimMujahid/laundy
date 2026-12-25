import { useQuery } from "@tanstack/react-query";
import { useRef, type ReactNode } from "react";
import { LoadFailure } from "@/components/shop/load-failure";
import { OutcomeUnknown } from "@/components/shop/outcome-unknown";
import { StaleNotice } from "@/components/shop/stale-notice";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { usePriceSave, type PriceSaveState } from "@/lib/hooks/use-price-save";
import { isRefused } from "@/lib/services/api/api";
import type { PriceList } from "@/lib/services/api/shop/shop.api";
import { priceListQueryOptions } from "@/lib/services/api/shop/shop.queries";
import { formatShopTime } from "@/lib/utils/shop-time";
import { PriceForm } from "./price-form";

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

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1 className="text-2xl">Prices</h1>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <section
          ref={contentRef}
          aria-label="Prices"
          tabIndex={-1}
          className="flex flex-col gap-6 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:ring-offset-8"
          {...focusHandlers}
        >
          {!list && !hasFailed && isOnline ? (
            <p aria-busy="true">Loading prices…</p>
          ) : null}

          {list && (!isOnline || priceQuery.isError) ? (
            <StaleNotice
              confirmedAt={priceQuery.dataUpdatedAt}
              timeZone={timeZone}
            />
          ) : null}

          {hasFailed || (!list && !isOnline) ? (
            <LoadFailure
              title="Couldn't load the prices"
              error={priceQuery.error}
              isRetrying={priceQuery.isFetching}
              onRetry={() => void priceQuery.refetch()}
            />
          ) : null}

          {list ? (
            <>
              <LastChange list={list} timeZone={timeZone} />
              <PriceForm
                list={list}
                status={<SaveOutcome state={state} onCheckAgain={checkAgain} />}
                blockedReason={getBlockedReason(state, isOnline)}
                isLocked={state.step === "saving" || state.step === "unknown"}
                isSaved={state.step === "saved"}
                onEdit={clear}
                onSubmit={save}
              />
            </>
          ) : null}
        </section>
      </CardContent>
    </Card>
  );
}

function getBlockedReason(
  { step }: PriceSaveState,
  isOnline: boolean,
): string | null {
  if (step === "saving") {
    return "Saving…";
  }

  if (step === "unknown") {
    return "You can save again once the last save has been checked.";
  }

  return isOnline
    ? null
    : "Disconnected. Nothing can be saved until the connection is back.";
}

function LastChange({
  list: { setAt, staffName },
  timeZone,
}: {
  list: PriceList;
  timeZone: string;
}) {
  if (!setAt) {
    return null;
  }

  return (
    <p className="text-sm text-muted-foreground">
      Set{staffName ? ` by ${staffName}` : " when the shop was set up"},{" "}
      {formatShopTime(setAt, timeZone)}.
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
          title="Outcome unknown"
          isChecking={state.isChecking}
          onCheckAgain={onCheckAgain}
        >
          The new prices may or may not have been saved. Checking again sends
          the same change once more. It can only count once.
        </OutcomeUnknown>
      );
    case "refused":
      return (
        <Alert variant="destructive">
          <AlertTitle>The prices were not saved</AlertTitle>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      );

    case "saved": {
      // Other prices came after these before the reply did.
      const isReplaced =
        state.result.version !== state.request.expectedVersion + 1;

      return (
        <Alert role="status">
          <AlertTitle>
            {isReplaced
              ? "Your prices were saved, but no longer count"
              : "Prices saved"}
          </AlertTitle>
          <AlertDescription>
            {isReplaced
              ? "The prices were changed again after that. New orders use the ones shown above."
              : "New orders use them from now on."}
          </AlertDescription>
        </Alert>
      );
    }

    default:
      return null;
  }
}
