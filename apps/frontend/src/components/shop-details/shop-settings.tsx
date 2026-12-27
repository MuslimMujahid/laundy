import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Loading } from "@/components/brand/loading";
import { LanguageSetting } from "@/components/settings/language-setting";
import { LoadFailure } from "@/components/shop/load-failure";
import { OutcomeUnknown } from "@/components/shop/outcome-unknown";
import { Page } from "@/components/shop/page";
import { StaleNotice } from "@/components/shop/stale-notice";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  useDetailsSave,
  type DetailsSaveState,
} from "@/lib/hooks/use-details-save";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { t } from "@/lib/i18n";
import { isRefused } from "@/lib/services/api/api";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import type { ShopDetails } from "@/lib/services/api/shop-details/shop-details.api";
import { shopDetailsQueryOptions } from "@/lib/services/api/shop-details/shop-details.queries";
import { formatShopTime } from "@/lib/utils/shop-time";
import { DetailsForm } from "./details-form";

type ShopSettingsProps = {
  session: Pick<ShopSession, "membershipId" | "shop">;
};

/** The language of the shop, and what every nota says about it. */
export function ShopSettings({
  session: { membershipId, shop },
}: ShopSettingsProps) {
  const query = useQuery(shopDetailsQueryOptions());
  const isOnline = useIsOnline();
  const { state, save, checkAgain, clear } = useDetailsSave(membershipId);

  // An answer such as 403 replaces the texts shown before.
  const details = isRefused(query.error) ? undefined : query.data?.data;
  // While a first load is retried, the query forgets that it ever failed.
  const hasFailed = !details && query.errorUpdateCount > 0;

  return (
    <Page className="max-w-360">
      <h1 className="text-2xl font-bold lg:text-3xl">{t("Shop")}</h1>
      <LanguageSetting membershipId={membershipId} />
      {details && (!isOnline || query.isError) ? (
        <StaleNotice
          confirmedAt={query.dataUpdatedAt}
          timeZone={shop.timeZone}
        />
      ) : null}

      {details ? (
        <DetailsForm
          shopName={shop.name}
          details={details}
          header={<Title details={details} timeZone={shop.timeZone} />}
          status={<SaveOutcome state={state} onCheckAgain={checkAgain} />}
          blockedReason={getBlockedReason(state, isOnline)}
          isLocked={state.step === "saving" || state.step === "unknown"}
          onEdit={clear}
          onSubmit={save}
        />
      ) : (
        <>
          {hasFailed || !isOnline ? (
            <LoadFailure
              title={t("Couldn't load the shop details")}
              error={query.error}
              isRetrying={query.isFetching}
              onRetry={() => void query.refetch()}
            />
          ) : (
            <Loading>{t("Loading shop details…")}</Loading>
          )}
        </>
      )}
    </Page>
  );
}

function getBlockedReason(
  { step }: DetailsSaveState,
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

function Title({
  details: { setAt, staffName },
  timeZone,
}: {
  details: ShopDetails;
  timeZone: string;
}) {
  return (
    <div>
      <h2 id="texts-title" className="text-xl font-bold">
        {t("Texts on the nota")}
      </h2>
      <p className="mt-1 text-muted-foreground">
        {t(
          "Customers read these on every nota. What you leave empty isn't shown.",
        )}
      </p>
      {setAt ? (
        <p className="mt-1 text-muted-foreground">
          {t("Set by {name}, {time}.", {
            name: staffName ?? t("Someone"),
            time: formatShopTime(setAt, timeZone),
          })}
        </p>
      ) : null}
    </div>
  );
}

function SaveOutcome({
  state,
  onCheckAgain,
}: {
  state: DetailsSaveState;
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
            "The texts may or may not have been saved. Checking again sends the same change once more. It can only count once.",
          )}
        </OutcomeUnknown>
      );
    case "refused":
      return (
        <Alert variant="destructive">
          <AlertTitle>{t("The texts were not saved")}</AlertTitle>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      );

    case "saved": {
      // Other texts came after these before the reply did.
      const isReplaced =
        state.result.version !== state.request.expectedVersion + 1;

      return (
        <Alert role="status" variant={isReplaced ? "default" : "success"}>
          <AlertTitle>
            {isReplaced
              ? t("Your texts were saved, but no longer count")
              : t("Saved")}
          </AlertTitle>
          <AlertDescription>
            {isReplaced
              ? t(
                  "They were changed again after that. Notas show the ones on this page.",
                )
              : t("Every nota that is printed from now on has them.")}
          </AlertDescription>
        </Alert>
      );
    }

    default:
      return null;
  }
}
