import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { t } from "@/lib/i18n";
import { formatShopTime } from "@/lib/utils/shop-time";

type StaleNoticeProps = {
  /** When the server last confirmed what is shown, in milliseconds. */
  confirmedAt: number;
  timeZone: string;
  /** False if a refresh didn't come, but none is known to have failed. */
  isUnreachable?: boolean;
};

export function StaleNotice({
  confirmedAt,
  timeZone,
  isUnreachable = true,
}: StaleNoticeProps) {
  return (
    <Alert variant="destructive">
      <AlertTitle>{t("This may be out of date")}</AlertTitle>
      <AlertDescription>
        {isUnreachable ? `${t("Can't reach the server.")} ` : null}
        {t("Last confirmed {time}.", {
          time: formatShopTime(confirmedAt, timeZone),
        })}
      </AlertDescription>
    </Alert>
  );
}
