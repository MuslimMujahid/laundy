import { Link } from "@tanstack/react-router";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { IntakeNotice as Notice } from "@/lib/hooks/use-intake";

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
          <AlertTitle>No save was found</AlertTitle>
          <AlertDescription>
            Check the details, then save again. If the first save still arrives,
            you won&apos;t get a second ticket or a second payment.
          </AlertDescription>
        </Alert>
      );
    case "rates-changed":
      return (
        <Alert>
          <AlertTitle>The rates have changed</AlertTitle>
          <AlertDescription>
            Nothing was saved, not even a payment. Agree the new total with the
            customer, then confirm it.
          </AlertDescription>
        </Alert>
      );
    case "promo-over":
      return (
        <Alert>
          <AlertTitle>The promo can&apos;t be given any more</AlertTitle>
          <AlertDescription>
            Nothing was saved, not even a payment. Agree the total without it
            with the customer, then confirm it.
          </AlertDescription>
        </Alert>
      );
    case "different-ticket":
      return (
        <Alert variant="destructive">
          <AlertTitle>
            An earlier save went through as{" "}
            <Link
              to="/tickets/$reference"
              params={{ reference: notice.reference }}
            >
              {notice.reference}
            </Link>
          </AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            <p>
              What you just entered is different and was not saved. Open that
              ticket to compare. Only continue if this is another order.
            </p>
            <Button variant="outline" onClick={onStartNewTicket}>
              This is another order
            </Button>
          </AlertDescription>
        </Alert>
      );
    case "refused":
      return (
        <Alert variant="destructive">
          <AlertTitle>The ticket was not saved</AlertTitle>
          <AlertDescription>{notice.message}</AlertDescription>
        </Alert>
      );
  }
}
