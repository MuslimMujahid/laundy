import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { t } from "@/lib/i18n";
import {
  listPendingTicketActions,
  type OneTimeAction,
} from "@/lib/services/pending-ticket-action";

const NOTICES: Record<
  OneTimeAction,
  { title: () => string; advice: () => string }
> = {
  payment: {
    title: () => t("Check a payment"),
    advice: () =>
      t(
        "These tickets have a payment that may or may not have been recorded. Don't ask for the money again before you open the ticket.",
      ),
  },
  collection: {
    title: () => t("Check a collection"),
    advice: () =>
      t(
        "These tickets have a collection that may or may not have been recorded. Don't hand over the laundry before you open the ticket.",
      ),
  },
  departure: {
    title: () => t("Check a departure"),
    advice: () =>
      t(
        "These tickets may or may not have been sent out. Don't give the bag to anyone before you open the ticket.",
      ),
  },
};

const ACTIONS = ["payment", "collection", "departure"] as const;

/**
 * Points back to payments, collections and departures that staff left before seeing the
 * result, by a reload or by going to another page. Opening the ticket checks
 * them.
 */
export function PendingActionsNotice({ shopId }: { shopId: string }) {
  const [pending] = useState(() =>
    ACTIONS.map((action) => ({
      action,
      tickets: listPendingTicketActions(action, shopId),
    })).filter(({ tickets }) => tickets.length > 0),
  );

  return pending.map(({ action, tickets }) => (
    <Alert key={action} variant="destructive" className="rounded-none">
      <AlertTitle>{NOTICES[action].title()}</AlertTitle>
      <AlertDescription>
        <p>{NOTICES[action].advice()}</p>
        <ul>
          {tickets.map(({ ticketId, reference }) => (
            <li key={ticketId}>
              <Link to="/tickets/$reference" params={{ reference }}>
                {reference}
              </Link>
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  ));
}
