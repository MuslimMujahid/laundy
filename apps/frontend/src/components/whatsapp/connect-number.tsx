import { useQuery } from "@tanstack/react-query";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { toApiError } from "@/lib/services/api/api";
import { whatsappQrQueryOptions } from "@/lib/services/api/whatsapp/whatsapp.queries";
import { useNow } from "@/lib/hooks/use-now";

type ConnectNumberProps = {
  membershipId: string;
  onStop: () => void;
};

/** Shows a code for the shop's phone, and a new one before it expires. */
export function ConnectNumber({ membershipId, onStop }: ConnectNumberProps) {
  const query = useQuery(whatsappQrQueryOptions(membershipId));
  const now = useNow().wall;
  const qr = query.data?.data.qr;

  const isExpired =
    qr != null && now > query.dataUpdatedAt + qr.expiresInSeconds * 1000;

  // The last one isn't replaced, in case the owner has gone away.
  const isLast = query.dataUpdatedAt > 0 && !query.isFetching && isExpired;

  const newCode = (
    <Button
      variant="outline"
      focusableWhenDisabled
      disabled={query.isFetching}
      onClick={() => void query.refetch()}
    >
      {query.isFetching ? t("Getting a code…") : t("Show a new code")}
    </Button>
  );

  return (
    <div className="flex flex-col gap-5 md:flex-row md:gap-8">
      <div className="flex size-72 shrink-0 flex-col items-center justify-center gap-4 self-center rounded-lg border bg-white p-3 text-center md:self-start">
        {qr && !isLast && !query.isError ? (
          <img
            src={`data:image/png;base64,${qr.png}`}
            alt={t("Code to scan with the shop's phone")}
            className="size-full"
          />
        ) : null}
        {query.isPending ? (
          <p aria-busy="true">{t("Getting a code from WhatsApp…")}</p>
        ) : null}
        {query.data && !qr ? (
          <p role="status">{t("The number is connected. One moment…")}</p>
        ) : null}
        {isLast && !query.isError ? (
          <>
            <p role="status">{t("This code has expired.")}</p>
            {newCode}
          </>
        ) : null}
        {query.isError ? newCode : null}
      </div>

      <div className="flex flex-col items-start gap-4">
        {query.isError ? (
          <Alert variant="destructive">
            <AlertTitle>{t("No code")}</AlertTitle>
            <AlertDescription>
              {toApiError(query.error, t("Please try again")).message}
            </AlertDescription>
          </Alert>
        ) : null}
        <ol className="flex list-decimal flex-col gap-2 pl-5">
          <li>{t("Open WhatsApp on the phone with the shop's number.")}</li>
          <li>{t("Go to Linked devices, and tap Link a device.")}</li>
          <li>{t("Point the phone at this code.")}</li>
        </ol>
        <p className="text-muted-foreground">
          {t(
            "Whoever scans the code connects their own number, so only do this with the shop's phone. The code changes by itself.",
          )}
        </p>
        <Button variant="outline" onClick={onStop}>
          {t("Cancel")}
        </Button>
      </div>
    </div>
  );
}
