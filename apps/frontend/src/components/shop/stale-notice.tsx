import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
      <AlertTitle>This may be out of date</AlertTitle>
      <AlertDescription>
        {isUnreachable ? "Can't reach the server. " : null}Last confirmed{" "}
        {formatShopTime(confirmedAt, timeZone)}.
      </AlertDescription>
    </Alert>
  );
}
