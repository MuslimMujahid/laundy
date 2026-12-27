import { singlePress } from "@/components/forms/single-press";
import { NotaButton, useNotaPrint } from "@/components/nota/print-nota";
import { Button } from "@/components/ui/button";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import type { OrderForm, OrderWork } from "./ticket-corrections";
import { NEW_HOLD, type HoldWork } from "./ticket-holds";

const BLOCKED_REASON_ID = "ticket-actions-blocked-reason";

const ORDER_ACTIONS: { form: OrderForm; label: string }[] = [
  { form: "correct", label: "Correct this ticket" },
  { form: "cancel", label: "Cancel this order" },
];

type TicketActionsProps = {
  ticket: Ticket;
  shopName: string;
  holdWork: HoldWork;
  orderWork: OrderWork;
  /** Call before a form opens. */
  onOpen: () => void;
};

/** What isn't part of the ordinary way of a ticket. */
export function TicketActions({
  ticket,
  shopName,
  holdWork,
  orderWork,
  onOpen,
}: TicketActionsProps) {
  const nota = useNotaPrint({ ticket, shopName });
  const { canAdd, openHolds } = holdWork;
  const { canChange, closedNote } = orderWork;

  const blockedReason =
    (canAdd ? holdWork.blockedReason : null) ??
    (canChange ? orderWork.blockedReason : null) ??
    (nota.hasNota && !nota.isOnline
      ? "Disconnected. No nota can be printed until the connection is back."
      : null);

  return (
    <div className="flex flex-col gap-2 @2xl:ml-auto @2xl:items-end">
      <div className="flex flex-col gap-3 empty:hidden @2xl:flex-row @2xl:flex-wrap @2xl:justify-end">
        <NotaButton nota={nota} aria-describedby={BLOCKED_REASON_ID} />
        {canAdd ? (
          <Button
            variant="outline"
            focusableWhenDisabled
            autoFocus={holdWork.closedForm === NEW_HOLD}
            disabled={holdWork.blockedReason !== null}
            aria-describedby={BLOCKED_REASON_ID}
            {...singlePress(() => {
              onOpen();
              holdWork.setOpenForm(NEW_HOLD);
            })}
          >
            {openHolds.length > 0 ? "Add another hold" : "Put on hold"}
          </Button>
        ) : null}
        {canChange
          ? ORDER_ACTIONS.map(({ form, label }) => (
              <Button
                key={form}
                variant="outline"
                focusableWhenDisabled
                autoFocus={orderWork.closedForm === form}
                disabled={orderWork.blockedReason !== null}
                aria-describedby={BLOCKED_REASON_ID}
                {...singlePress(() => {
                  onOpen();
                  orderWork.open(form);
                })}
              >
                {label}
              </Button>
            ))
          : null}
      </div>
      <p
        id={BLOCKED_REASON_ID}
        role="status"
        className="text-sm text-muted-foreground empty:absolute @2xl:text-right"
      >
        {blockedReason}
      </p>
      <p
        role="status"
        className="text-sm empty:absolute @2xl:max-w-105 @2xl:text-right"
      >
        {nota.failure}
      </p>
      {closedNote ? (
        <p className="text-sm text-muted-foreground @2xl:max-w-105 @2xl:text-right">
          {closedNote}
        </p>
      ) : null}
    </div>
  );
}
