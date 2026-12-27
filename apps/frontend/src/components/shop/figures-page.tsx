import { useRef, type ReactNode } from "react";
import { Loading } from "@/components/brand/loading";
import { LoadFailure } from "@/components/shop/load-failure";
import { Page } from "@/components/shop/page";
import { RecoveryNotice } from "@/components/shop/recovery-notice";
import { StaleNotice } from "@/components/shop/stale-notice";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { t } from "@/lib/i18n";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import { formatShopTime } from "@/lib/utils/shop-time";

type FiguresPageProps = {
  title: string;
  loadingText: string;
  failedTitle: string;
  session: ShopSession;
  /** When the server added the figures up. Undefined until there are any. */
  takenAt: string | undefined;
  query: {
    error: Error | null;
    isError: boolean;
    isFetching: boolean;
    refetch: () => Promise<unknown>;
  };
  /** Leads to other days. */
  nav: ReactNode;
  /** The figures. Not shown until there are any. */
  children: ReactNode;
};

/** The shop's money for its owner, with everything that makes it incomplete. */
export function FiguresPage({
  title,
  loadingText,
  failedTitle,
  session: { shop, recoveries },
  takenAt,
  query,
  nav,
  children,
}: FiguresPageProps) {
  const isOnline = useIsOnline();
  const contentRef = useRef<HTMLElement>(null);
  const focusHandlers = useFocusRecovery(contentRef);
  const { timeZone } = shop;
  const hasFailed = query.isError || !isOnline;

  return (
    <section
      ref={contentRef}
      aria-labelledby="figures-title"
      tabIndex={-1}
      className="focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      {...focusHandlers}
    >
      <Page className="max-w-360 gap-4 lg:gap-6 lg:py-9">
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1">
          <h1 id="figures-title" className="text-2xl font-bold lg:text-3xl">
            {title}
          </h1>
          {takenAt ? (
            <p className="text-muted-foreground">
              {t("Checked {time}", { time: formatShopTime(takenAt, timeZone) })}
            </p>
          ) : null}
        </div>

        {nav}

        {takenAt && hasFailed ? (
          <StaleNotice confirmedAt={Date.parse(takenAt)} timeZone={timeZone} />
        ) : null}

        <RecoveryNotice recoveries={recoveries} timeZone={timeZone} />

        {shop.operatingMode === "web" ? null : (
          <Alert role="note">
            <AlertTitle>{t("Payments on phones may be missing")}</AlertTitle>
            <AlertDescription>
              {t(
                "Phones in the shop can work without the internet. What they haven't sent yet isn't in these totals.",
              )}
            </AlertDescription>
          </Alert>
        )}

        {takenAt ? children : null}

        {!takenAt && hasFailed ? (
          <LoadFailure
            title={failedTitle}
            error={query.error}
            isRetrying={query.isFetching}
            onRetry={() => void query.refetch()}
          />
        ) : null}

        {!takenAt && !hasFailed ? <Loading>{loadingText}</Loading> : null}
      </Page>
    </section>
  );
}
