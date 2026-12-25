import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { listPendingTicketActions } from "@/lib/services/pending-ticket-action";

/**
 * Points back to payments that staff left before seeing the result, by a reload
 * or by going to another page. Opening the ticket checks the payment.
 */
export function PendingPaymentsNotice({ shopId }: { shopId: string }) {
  const [pending] = useState(() => listPendingTicketActions("payment", shopId));

  return pending.length === 0 ? null : (
    <Alert variant="destructive">
      <AlertTitle>Check a payment</AlertTitle>
      <AlertDescription>
        <p>
          These tickets have a payment that may or may not have been recorded.
          Don&apos;t ask for the money again before you open the ticket.
        </p>
        <ul>
          {pending.map(({ ticketId, reference }) => (
            <li key={ticketId}>
              <Link to="/tickets/$reference" params={{ reference }}>
                {reference}
              </Link>
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
}
