import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
      <AlertTitle>Some records are missing</AlertTitle>
      <AlertDescription>
        {recoveries.map(({ recordsUntil, startedAt }) => (
          <p key={startedAt}>
            The records came back from a backup. Everything saved from{" "}
            {formatShopTime(recordsUntil, timeZone)} to{" "}
            {formatShopTime(startedAt, timeZone)} is lost.
          </p>
        ))}
        {recoveries.some(({ hasUncheckedTickets }) => hasUncheckedTickets) ? (
          <p>
            Orders marked &quot;Not checked&quot; may have been paid or picked
            up since. An owner has to check each of them at the shop.
          </p>
        ) : null}
        <p>
          Orders taken in during that time aren&apos;t here at all, so take them
          in again at the shop. Put the old number after the customer&apos;s
          name, such as &quot;Ibu Sari (W-0017)&quot;, so that their paper
          ticket can still be found.
        </p>
      </AlertDescription>
    </Alert>
  );
}
