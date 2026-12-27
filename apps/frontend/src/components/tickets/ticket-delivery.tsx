import { TriangleAlertIcon } from "lucide-react";
import { useState } from "react";
import { singlePress } from "@/components/forms/single-press";
import { PaperButton, usePaperPrint } from "@/components/nota/print-papers";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { useOpenForm } from "@/lib/hooks/use-open-form";
import { useTicketChange } from "@/lib/hooks/use-ticket-change";
import { t } from "@/lib/i18n";
import type {
  ChangeDeliveryVariables,
  Ticket,
} from "@/lib/services/api/tickets/tickets.api";
import {
  useChangeDelivery,
  useEndTrip,
} from "@/lib/services/api/tickets/tickets.queries";
import { cn } from "@/lib/utils/cn";
import { formatRupiah } from "@/lib/utils/pricing";
import { describeDayAndTime, describePast } from "@/lib/utils/shop-time";
import { getBlockedReason } from "./blocked-reason";
import { ChangeOutcome } from "./change-outcome";
import { DeliveryForm } from "./delivery-form";
import { TicketSection } from "./ticket-section";
import {
  BroughtBackForm,
  DeliveredForm,
  type TripResultValues,
} from "./trip-result-forms";
import { findOpenTrip } from "./trips";
import { WorkPart } from "./work-card";

const BLOCKED_REASON_ID = "delivery-blocked-reason";

export type DeliveryFormName = "change" | "delivered" | "brought-back";

/** With `tripId` this ends a trip, and without it the plan is changed. */
export type DeliveryWorkChange =
  | (Pick<
      ChangeDeliveryVariables,
      | "expectedRevision"
      | "delivery"
      | "pickupFeeId"
      | "customerPhone"
      | "isConfirmed"
    > & { tripId?: undefined })
  | (TripResultValues & { tripId: string });

type DeliveryWorkOptions = {
  ticket: Ticket;
  membershipId: string;
  /** Whether this person takes orders in and gives them back here. */
  isActive: boolean;
  /** Whether orders of this shop can be brought to the customer. */
  isOffered: boolean;
  /** Whether this page may have just sent the order out. */
  isDepartureUncertain: boolean;
  /** Whether staff are saying who takes the order along. */
  isDepartureAsked: boolean;
};

export type DeliveryWork = ReturnType<typeof useDeliveryWork>;

/** Kept by the page, because an unknown total also stops the payment. */
export function useDeliveryWork({
  ticket,
  membershipId,
  isActive,
  isOffered,
  isDepartureUncertain,
  isDepartureAsked,
}: DeliveryWorkOptions) {
  const { mutateAsync: changeDelivery } = useChangeDelivery();
  const { mutateAsync: endTrip } = useEndTrip();
  const isOnline = useIsOnline();

  const { state, save, checkAgain } = useTicketChange<DeliveryWorkChange>({
    ticket,
    membershipId,
    send: (change) =>
      change.tripId === undefined ? changeDelivery(change) : endTrip(change),
  });

  const saved = state.step === "idle" ? state.saved : null;

  // What was typed since an attempt that arrived late isn't part of it.
  const isLate = state.step === "idle" && state.isLate;
  const forms = useOpenForm(isLate ? null : saved);

  // What staff base the change on, even if the ticket changes meanwhile.
  const [openedOn, setOpenedOn] = useState(ticket);

  const openTrip = findOpenTrip(ticket);

  const isOpen =
    isActive &&
    !ticket.collection &&
    !ticket.cancellation &&
    !ticket.recovery &&
    ticket.holds.every(({ resolution }) => resolution);

  const canChange =
    isOpen &&
    !openTrip &&
    !isDepartureUncertain &&
    // One that is for delivery already goes on after the shop stopped.
    (isOffered || ticket.delivery !== null);

  const canEnd = isOpen && openTrip !== null;
  const chosenForm = forms.openForm as DeliveryFormName | null;
  const isPossible = chosenForm === "change" ? canChange : canEnd;
  const openForm = isPossible ? chosenForm : null;

  const isOutdated =
    openForm === "change" && openedOn.revision !== ticket.revision;

  return {
    state,
    save,
    checkAgain,
    openTrip,
    canChange,
    canEnd,
    openForm,
    closedForm: forms.closedForm,
    openedOn,
    open: (form: DeliveryFormName) => {
      setOpenedOn(ticket);
      forms.setOpenForm(form);
    },
    close: () => forms.setOpenForm(null),
    /** Whether a change was sent, but not yet known to be saved or refused. */
    isUncertain: state.step === "saving" || state.step === "unknown",
    /** Whether that change can make the total something else. */
    isTotalUncertain:
      "change" in state &&
      state.step !== "stopped" &&
      state.change.tripId === undefined,
    /** Whether this page has just changed the plan, with nothing after it. */
    isPlanChanged:
      saved !== null &&
      saved.tripId === undefined &&
      openForm === null &&
      openTrip === null &&
      !isDepartureAsked,
    blockedReason:
      getBlockedReason(
        state.step,
        isOnline,
        t("You can go on once the last change has been checked."),
      ) ??
      (isOutdated
        ? t(
            "This ticket was changed after you opened this. Go back, then start again from the new values.",
          )
        : null),
  };
}

type TicketDeliveryProps = { ticket: Ticket; work: DeliveryWork };

/** The forms about a delivery, and what became of them. */
export function TicketDelivery({ ticket, work }: TicketDeliveryProps) {
  const { state, save, openForm, openedOn, openTrip, blockedReason } = work;

  if (openForm === null && !work.isPlanChanged && state.step === "idle") {
    return null;
  }

  const isEnding = "change" in state && state.change.tripId !== undefined;
  const frame = { blockedReason, onCancel: work.close };

  const end = (values: TripResultValues) =>
    openTrip
      ? save({ ...values, tripId: openTrip.actionId })
      : Promise.resolve();

  return (
    <TicketSection title={t("Home delivery")} isTitleHidden>
      <ChangeOutcome
        state={state}
        unknown={{
          title: t("Outcome unknown"),
          advice: isEnding
            ? t(
                "How this trip ended may or may not have been saved. Leave the laundry where it is until this has been checked.",
              )
            : t(
                "This change may or may not have been saved. Don't send the order out or take a payment until this has been checked.",
              ),
        }}
        onCheckAgain={work.checkAgain}
        canTryAgain={isEnding ? work.canEnd : work.canChange}
      />
      {work.isPlanChanged ? (
        <Alert variant="success" role="status" className="rounded-none">
          <AlertTitle>
            {ticket.delivery
              ? t("The delivery was saved")
              : t("The customer now collects it at the shop")}
          </AlertTitle>
          <AlertDescription>
            {t("The total is {total}.", {
              total: formatRupiah(ticket.totalIdr),
            })}
          </AlertDescription>
        </Alert>
      ) : null}
      {openForm === "change" ? (
        <WorkPart>
          <DeliveryForm
            ticket={openedOn}
            onSubmit={(values) =>
              save({ ...values, expectedRevision: openedOn.revision })
            }
            {...frame}
          />
        </WorkPart>
      ) : null}
      {openForm === "delivered" ? (
        <WorkPart>
          <DeliveredForm onSubmit={end} {...frame} />
        </WorkPart>
      ) : null}
      {openForm === "brought-back" ? (
        <WorkPart>
          <BroughtBackForm onSubmit={end} {...frame} />
        </WorkPart>
      ) : null}
    </TicketSection>
  );
}

type DeliveryPlanProps = TicketDeliveryProps & {
  shopName: string;
  now: number;
  /** Whether a form above asks for an answer first. */
  isFormOpen: boolean;
  /** Call before a form opens. */
  onOpen: () => void;
};

/** Where the order goes and when. Nothing if the customer collects it. */
export function DeliveryPlan({
  ticket,
  work,
  shopName,
  now,
  isFormOpen,
  onOpen,
}: DeliveryPlanProps) {
  const paper = usePaperPrint({ ticket, shopName });
  const { delivery, timeZone, collection } = ticket;

  if (!delivery) {
    return null;
  }

  const { openTrip } = work;
  const lastTrip = ticket.trips[0];
  const planned = describeDayAndTime(delivery.deliverAt, timeZone, now);

  const isLate =
    !collection &&
    !ticket.cancellation &&
    !ticket.recovery &&
    Date.parse(delivery.deliverAt) < now;

  return (
    <TicketSection title={t("Home delivery")} className="@container soft-card">
      <div className="flex flex-col gap-4 px-4 py-4 @2xl:flex-row @2xl:justify-between @2xl:gap-8 lg:px-6">
        <div className="flex min-w-0 flex-col gap-1">
          <p
            className={cn(
              "text-lg font-bold",
              isLate && "flex items-center gap-2 text-destructive",
            )}
          >
            {isLate ? (
              <TriangleAlertIcon
                aria-hidden="true"
                className="size-5 shrink-0 stroke-[2.25]"
              />
            ) : null}
            {isLate
              ? t("Planned for {time}, now late", { time: planned })
              : t("Planned for {time}", { time: planned })}
          </p>
          <p className="break-words">{delivery.address}</p>
          {delivery.note ? (
            <p className="break-words text-muted-foreground">{delivery.note}</p>
          ) : null}
          {openTrip ? (
            <p className="font-semibold">
              {t("{name} took it {time}", {
                name: openTrip.courierName,
                time: describePast(openTrip.departedAt, timeZone, now),
              })}
            </p>
          ) : null}
          {!openTrip && lastTrip?.outcome?.returnReason && !collection ? (
            <p>
              {t("Brought back {time}: {reason}", {
                time: describePast(lastTrip.outcome.endedAt, timeZone, now),
                reason: lastTrip.outcome.returnReason,
              })}
            </p>
          ) : null}
        </div>
        {collection ? null : (
          <div className="flex shrink-0 flex-col gap-2 @2xl:items-end">
            <div className="flex flex-col gap-3 empty:hidden @2xl:flex-row">
              <PaperButton
                print={paper}
                papers={["courier"]}
                aria-describedby={BLOCKED_REASON_ID}
              >
                {t("Print the courier's slip")}
              </PaperButton>
              {work.canChange && !isFormOpen ? (
                <Button
                  variant="outline"
                  focusableWhenDisabled
                  autoFocus={work.closedForm === "change"}
                  disabled={work.blockedReason !== null}
                  aria-describedby={BLOCKED_REASON_ID}
                  {...singlePress(() => {
                    onOpen();
                    work.open("change");
                  })}
                >
                  {t("Change the delivery")}
                </Button>
              ) : null}
            </div>
            <p
              id={BLOCKED_REASON_ID}
              role="status"
              className="text-sm text-muted-foreground empty:absolute"
            >
              {(work.canChange ? work.blockedReason : null) ??
                (paper.hasPapers && !paper.isOnline
                  ? t(
                      "Disconnected. Nothing can be printed until the connection is back.",
                    )
                  : null)}
            </p>
            <p role="status" className="text-sm empty:absolute">
              {paper.failure}
            </p>
          </div>
        )}
      </div>
      {paper.sheet}
    </TicketSection>
  );
}
