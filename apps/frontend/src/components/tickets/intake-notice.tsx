import { Link } from "@tanstack/react-router";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { IntakeNotice as Notice } from "@/lib/hooks/use-intake";
import { rich, t } from "@/lib/i18n";

type IntakeNoticeProps = {
  notice: Notice;
  onStartNewTicket: () => void;
};

/** Says what happened to the last save and what staff should do next. */
export function IntakeNotice({ notice, onStartNewTicket }: IntakeNoticeProps) {
  switch (notice.kind) {
    case "not-found":
      return (
        <Alert>
          <AlertTitle>{t("No save was found")}</AlertTitle>
          <AlertDescription>
            {t(
              "Check the details, then save again. If the first save still arrives, you won't get a second ticket or a second payment.",
            )}
          </AlertDescription>
        </Alert>
      );
    case "rates-changed":
      return (
        <Alert>
          <AlertTitle>{t("The rates have changed")}</AlertTitle>
          <AlertDescription>
            {t(
              "Nothing was saved, not even a payment. Agree the new total with the customer, then confirm it.",
            )}
          </AlertDescription>
        </Alert>
      );
    case "promo-over":
      return (
        <Alert>
          <AlertTitle>{t("The promo can't be given any more")}</AlertTitle>
          <AlertDescription>
            {t(
              "Nothing was saved, not even a payment. Agree the total without it with the customer, then confirm it.",
            )}
          </AlertDescription>
        </Alert>
      );
    case "delivery-changed":
      return (
        <Alert>
          <AlertTitle>
            {t("The fees for pickup and delivery have changed")}
          </AlertTitle>
          <AlertDescription>
            {t(
              "Nothing was saved, not even a payment. Choose the fee again, agree the new total with the customer, then confirm it.",
            )}
          </AlertDescription>
        </Alert>
      );
    case "pickup-over":
      return (
        <Alert variant="destructive">
          <AlertTitle>{t("Someone else was first")}</AlertTitle>
          <AlertDescription>
            <p>
              {rich(
                "Nothing was saved, not even a payment. A colleague made the order for this bag already, or cancelled the request. Look at the {link}.",
                { link: <Link to="/pickups">{t("home pickups")}</Link> },
              )}
            </p>
          </AlertDescription>
        </Alert>
      );
    case "different-ticket":
      return (
        <Alert variant="destructive">
          <AlertTitle>
            {rich("An earlier save went through as {link}", {
              link: (
                <Link
                  to="/tickets/$reference"
                  params={{ reference: notice.reference }}
                >
                  {notice.reference}
                </Link>
              ),
            })}
          </AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            <p>
              {t(
                "What you just entered is different and was not saved. Open that ticket to compare. Only continue if this is another order.",
              )}
            </p>
            <Button variant="outline" onClick={onStartNewTicket}>
              {t("This is another order")}
            </Button>
          </AlertDescription>
        </Alert>
      );
    case "refused":
      return (
        <Alert variant="destructive">
          <AlertTitle>{t("The ticket was not saved")}</AlertTitle>
          <AlertDescription>{notice.message}</AlertDescription>
        </Alert>
      );
  }
}
