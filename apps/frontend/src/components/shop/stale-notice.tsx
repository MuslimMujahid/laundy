import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { formatShopTime } from "@/lib/utils/shop-time";

type StaleNoticeProps = {
  /** When the server last confirmed what is shown, in milliseconds. */
  confirmedAt: number;
  timeZone: string;
};

export function StaleNotice({ confirmedAt, timeZone }: StaleNoticeProps) {
  return (
    <Alert>
      <AlertTitle>This may be out of date</AlertTitle>
      <AlertDescription>
        Can&apos;t reach the server. Last confirmed{" "}
        {formatShopTime(confirmedAt, timeZone)}.
      </AlertDescription>
    </Alert>
  );
}
