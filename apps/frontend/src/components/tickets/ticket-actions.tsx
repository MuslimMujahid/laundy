import { singlePress } from "@/components/forms/single-press";
import { PaperButton, usePaperPrint } from "@/components/nota/print-papers";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import type { OrderForm, OrderWork } from "./ticket-corrections";
import type { DeliveryWork } from "./ticket-delivery";
import { NEW_HOLD, type HoldWork } from "./ticket-holds";

const BLOCKED_REASON_ID = "ticket-actions-blocked-reason";

const ORDER_ACTIONS: { form: OrderForm; label: () => string }[] = [
  { form: "correct", label: () => t("Correct this ticket") },
  { form: "cancel", label: () => t("Cancel this order") },
];

type TicketActionsProps = {
  ticket: Ticket;
  shopName: string;
  holdWork: HoldWork;
  orderWork: OrderWork;
  deliveryWork: DeliveryWork;
  /** Call before a form opens. */
  onOpen: () => void;
};

/** What isn't part of the ordinary way of a ticket. */
export function TicketActions({
  ticket,
  shopName,
  holdWork,
  orderWork,
  deliveryWork,
  onOpen,
}: TicketActionsProps) {
  const paper = usePaperPrint({ ticket, shopName });
  const { canAdd, openHolds } = holdWork;
  const { canCorrect, canCancel, closedNote } = orderWork;

  const orderActions = ORDER_ACTIONS.filter(({ form }) =>
    form === "correct" ? canCorrect : canCancel,
  );

  // An order for delivery has this beside its address.
  const canBring = ticket.delivery === null && deliveryWork.canChange;

  const blockedReason =
    (canAdd ? holdWork.blockedReason : null) ??
    (orderActions.length > 0 ? orderWork.blockedReason : null) ??
    (canBring ? deliveryWork.blockedReason : null) ??
    (paper.hasPapers && !paper.isOnline
      ? t("Disconnected. Nothing can be printed until the connection is back.")
      : null);

  return (
    <div className="flex flex-col gap-2 @2xl:ml-auto @2xl:items-end">
      <div className="flex flex-col gap-3 empty:hidden @2xl:flex-row @2xl:flex-wrap @2xl:justify-end">
        <PaperButton
          print={paper}
          papers={["nota"]}
          aria-describedby={BLOCKED_REASON_ID}
        >
          {t("Print nota")}
        </PaperButton>
        {ticket.collection ? null : (
          <PaperButton
            print={paper}
            papers={["bag"]}
            aria-describedby={BLOCKED_REASON_ID}
          >
            {t("Print bag paper")}
          </PaperButton>
        )}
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
            {openHolds.length > 0 ? t("Add another hold") : t("Put on hold")}
          </Button>
        ) : null}
        {canBring ? (
          <Button
            variant="outline"
            focusableWhenDisabled
            autoFocus={deliveryWork.closedForm === "change"}
            disabled={deliveryWork.blockedReason !== null}
            aria-describedby={BLOCKED_REASON_ID}
            {...singlePress(() => {
              onOpen();
              deliveryWork.open("change");
            })}
          >
            {t("Bring it to the customer")}
          </Button>
        ) : null}
        {orderActions.map(({ form, label }) => (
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
            {label()}
          </Button>
        ))}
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
        {paper.failure}
      </p>
      {closedNote ? (
        <p className="text-sm text-muted-foreground @2xl:max-w-105 @2xl:text-right">
          {closedNote}
        </p>
      ) : null}
      {paper.sheet}
    </div>
  );
}
