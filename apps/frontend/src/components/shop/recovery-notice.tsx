import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { t } from "@/lib/i18n";
import type { NoticedRecovery } from "@/lib/services/api/shop/shop.api";
import { formatShopTime } from "@/lib/utils/shop-time";

type RecoveryNoticeProps = {
  recoveries: NoticedRecovery[];
  timeZone: string;
};

/** Says which records are missing, and what people at the shop do about it. */
export function RecoveryNotice({ recoveries, timeZone }: RecoveryNoticeProps) {
  if (recoveries.length === 0) {
    return null;
  }

  return (
    <Alert variant="destructive" role="note">
      <AlertTitle>{t("Some records are missing")}</AlertTitle>
      <AlertDescription>
        {recoveries.map(({ recordsUntil, startedAt }) => (
          <p key={startedAt}>
            {t(
              "The records came back from a backup. Everything saved from {start} to {end} is lost.",
              {
                start: formatShopTime(recordsUntil, timeZone),
                end: formatShopTime(startedAt, timeZone),
              },
            )}
          </p>
        ))}
        {recoveries.some(({ hasUncheckedTickets }) => hasUncheckedTickets) ? (
          <p>
            {t(
              'Orders marked "Not checked" may have been paid or picked up since. An owner has to check each of them at the shop.',
            )}
          </p>
        ) : null}
        <p>
          {t(
            "Orders taken in during that time aren't here at all, so take them in again at the shop. Put the old number after the customer's name, such as \"Ibu Sari (W-0017)\", so that their paper ticket can still be found.",
          )}
        </p>
      </AlertDescription>
    </Alert>
  );
}
