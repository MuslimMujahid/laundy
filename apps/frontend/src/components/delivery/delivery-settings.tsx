import { useQuery } from "@tanstack/react-query";
import { useRef, type ReactNode } from "react";
import { Loading } from "@/components/brand/loading";
import { PricesNav } from "@/components/prices/prices-nav";
import { LoadFailure } from "@/components/shop/load-failure";
import { OutcomeUnknown } from "@/components/shop/outcome-unknown";
import { Page } from "@/components/shop/page";
import { StaleNotice } from "@/components/shop/stale-notice";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  useDeliverySettingsSave,
  type DeliverySaveState,
} from "@/lib/hooks/use-delivery-settings-save";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { t } from "@/lib/i18n";
import { isRefused } from "@/lib/services/api/api";
import type { DeliverySettings } from "@/lib/services/api/delivery/delivery.api";
import { deliverySettingsQueryOptions } from "@/lib/services/api/delivery/delivery.queries";
import { formatShopTime } from "@/lib/utils/shop-time";
import { SettingsForm } from "./settings-form";

type DeliverySettingsPageProps = { membershipId: string; timeZone: string };

/** Where the owner says whether the shop fetches and delivers, and for how much. */
export function DeliverySettingsPage({
  membershipId,
  timeZone,
}: DeliverySettingsPageProps) {
  const query = useQuery(deliverySettingsQueryOptions(membershipId));
  const isOnline = useIsOnline();
  const contentRef = useRef<HTMLElement>(null);
  const focusHandlers = useFocusRecovery(contentRef);

  const { state, save, checkAgain, clear } =
    useDeliverySettingsSave(membershipId);

  // An answer such as 403 replaces the settings shown before.
  const settings = isRefused(query.error) ? undefined : query.data?.data;
  // While a first load is retried, the query forgets that it ever failed.
  const hasFailed = !settings && query.errorUpdateCount > 0;

  return (
    <section
      ref={contentRef}
      aria-label={t("Pickup and delivery")}
      tabIndex={-1}
      className="focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      {...focusHandlers}
    >
      <Page className="max-w-360">
        <h1 className="text-2xl font-bold lg:text-3xl">{t("Prices")}</h1>
        <PricesNav current="/prices/delivery" />
        {settings && (!isOnline || query.isError) ? (
          <StaleNotice confirmedAt={query.dataUpdatedAt} timeZone={timeZone} />
        ) : null}

        {settings ? (
          <SettingsForm
            settings={settings}
            header={
              settings.savedAt && settings.staffName ? (
                <p className="text-muted-foreground">
                  {t("Set by {name}, {time}.", {
                    name: settings.staffName,
                    time: formatShopTime(settings.savedAt, timeZone),
                  })}
                </p>
              ) : null
            }
            status={<SaveOutcome state={state} onCheckAgain={checkAgain} />}
            blockedReason={getBlockedReason(state, isOnline)}
            isLocked={state.step === "saving" || state.step === "unknown"}
            onEdit={clear}
            onSubmit={save}
          />
        ) : null}

        {!settings && (hasFailed || !isOnline) ? (
          <LoadFailure
            title={t("Couldn't load the settings")}
            error={query.error}
            isRetrying={query.isFetching}
            onRetry={() => void query.refetch()}
          />
        ) : null}

        {!settings && !hasFailed && isOnline ? (
          <Loading>{t("Loading the settings…")}</Loading>
        ) : null}
      </Page>
    </section>
  );
}

function getBlockedReason(
  { step }: DeliverySaveState,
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

function describeOffer({
  offersDelivery,
  offersPickup,
}: DeliverySettings): string {
  if (offersDelivery && offersPickup) {
    return t("Staff can use home pickup and home delivery from now on.");
  }

  if (offersPickup) {
    return t("Staff can save requests for home pickup from now on.");
  }

  return offersDelivery
    ? t("Staff can choose home delivery for orders from now on.")
    : t("Customers bring and collect new orders themselves from now on.");
}

function SaveOutcome({
  state,
  onCheckAgain,
}: {
  state: DeliverySaveState;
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
            "The settings may or may not have been saved. Checking again sends the same change once more. It can only count once.",
          )}
        </OutcomeUnknown>
      );
    case "refused":
      return (
        <Alert variant="destructive">
          <AlertTitle>{t("The settings were not saved")}</AlertTitle>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      );

    case "saved":
      return (
        <Alert role="status" variant="success">
          <AlertTitle>{t("Settings saved")}</AlertTitle>
          <AlertDescription>{describeOffer(state.result)}</AlertDescription>
        </Alert>
      );

    default:
      return null;
  }
}
