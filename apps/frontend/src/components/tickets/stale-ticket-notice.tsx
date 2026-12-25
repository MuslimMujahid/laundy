import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { formatShopTime } from "@/lib/utils/shop-time";

type StaleTicketNoticeProps = {
  /** When the server last confirmed the ticket, in milliseconds. */
  confirmedAt: number;
  timeZone: string;
};

export function StaleTicketNotice({
  confirmedAt,
  timeZone,
}: StaleTicketNoticeProps) {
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
