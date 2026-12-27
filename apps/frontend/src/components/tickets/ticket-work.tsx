import { useRef } from "react";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { useNow } from "@/lib/hooks/use-now";
import { t } from "@/lib/i18n";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import { getNextStep } from "./next-step";
import { NextStepBand } from "./next-step-band";
import { TicketActions } from "./ticket-actions";
import { getAnswers } from "./ticket-answers";
import { TicketCheck, useCheckWork } from "./ticket-check";
import { TicketCollection, useCollection } from "./ticket-collection";
import {
  CancelledNotice,
  TicketCorrections,
  useOrderWork,
} from "./ticket-corrections";
import {
  DeliveryPlan,
  TicketDelivery,
  useDeliveryWork,
} from "./ticket-delivery";
import { TicketDeparture, useDeparture } from "./ticket-departure";
import { TicketHistory } from "./ticket-history";
import { TicketHolds, useHoldWork } from "./ticket-holds";
import { TicketMessages } from "./ticket-messages";
import { TicketPayment, usePayment } from "./ticket-payment";
import { ReopenPart, TicketServices, useLineWork } from "./ticket-progress";
import { TicketSection } from "./ticket-section";
import { Answers } from "./work-card";

export type TicketPerson = {
  membershipId: string;
  /** Whether this person may start, finish and reopen services here. */
  canChangeProgress: boolean;
  /** Whether this person takes payments here. */
  isCounterStaff: boolean;
  /** Whether this is the owner, in a session at the shop. */
  isOwnerAtShop: boolean;
  shop: Pick<
    ShopSession["shop"],
    "id" | "name" | "operatingMode" | "offersDelivery"
  >;
};

type TicketWorkProps = TicketPerson & { ticket: Ticket };

/** What people do with the ticket: one next step, and everything around it. */
export function TicketWork({
  ticket,
  membershipId,
  canChangeProgress,
  isCounterStaff,
  isOwnerAtShop,
  shop,
}: TicketWorkProps) {
  const isOnline = useIsOnline();
  const now = useNow().wall;

  // In any other shop, these changes go through the designated phone.
  const isWebOnly = shop.operatingMode === "web";

  const checkWork = useCheckWork(
    ticket,
    membershipId,
    isWebOnly && isOwnerAtShop,
  );

  const holdWork = useHoldWork({
    ticket,
    membershipId,
    canHold: isWebOnly && (isCounterStaff || isOwnerAtShop),
    canSettle: isWebOnly && isOwnerAtShop,
  });

  const orderWork = useOrderWork({
    ticket,
    membershipId,
    isOwnerAtShop,
    isCounterStaff,
    isWebOnly,
  });

  const lineWork = useLineWork({
    ticket,
    membershipId,
    canChange:
      canChangeProgress &&
      !ticket.collection &&
      !ticket.cancellation &&
      !ticket.recovery &&
      !ticket.outAt,
    isCancelUncertain: orderWork.isCancelUncertain,
  });

  const counterWork = {
    ticket,
    shopId: shop.id,
    membershipId,
    isActive: isCounterStaff && isWebOnly,
  };

  const payment = usePayment(counterWork);
  const collection = useCollection(counterWork, holdWork.isUncertain);

  const departure = useDeparture(
    counterWork,
    holdWork.isUncertain || orderWork.isUncertain,
  );

  const deliveryWork = useDeliveryWork({
    ticket,
    membershipId,
    isActive: counterWork.isActive,
    isOffered: shop.offersDelivery,
    isDepartureUncertain:
      departure.isUnknown || departure.state.step === "sending",
    isDepartureAsked: departure.isAsking,
  });

  const cardRef = useRef<HTMLElement>(null);
  const focusHandlers = useFocusRecovery(cardRef);

  const isFormOpen =
    checkWork.isFormOpen ||
    holdWork.isAdding ||
    holdWork.settling !== undefined ||
    orderWork.openForm !== null ||
    deliveryWork.openForm !== null;

  // Whatever asks for an answer first takes the place of the next step.
  const isStepShown =
    !isFormOpen &&
    !lineWork.reopenedLine &&
    !payment.isAsking &&
    !payment.isUncertain &&
    !collection.isAsking &&
    !collection.isUnknown &&
    !departure.isAsking &&
    !departure.isUnknown &&
    !deliveryWork.isUncertain &&
    !holdWork.isUncertain &&
    !orderWork.isUncertain &&
    lineWork.state.step !== "unknown";

  const step = isStepShown
    ? getNextStep(ticket, { now, isOnline, isWebOnly })
    : null;

  const answers = getAnswers(ticket, {
    now,
    canSettle: holdWork.canSettle,
    doubts: {
      isOnline,
      payment: payment.isUncertain,
      collection: collection.isUnknown,
      departure: departure.isUnknown,
      delivery: deliveryWork.state.step === "unknown",
      isCollectedByOthers: collection.outcome?.kind === "someone-else",
      line: lineWork.state.step === "unknown",
      hold: holdWork.state.step === "unknown",
      order: orderWork.state.step === "unknown",
    },
  });

  const closeQuestions = () => {
    payment.close();
    collection.close();
    departure.close();
  };

  /** Also forgets which form was left last, so its button keeps still. */
  const closeEverything = () => {
    closeQuestions();
    checkWork.setOpenForm(null);
    holdWork.setOpenForm(null);
    orderWork.close();
    deliveryWork.close();
  };

  return (
    <div className="flex flex-col gap-4 lg:gap-5" {...focusHandlers}>
      <section
        ref={cardRef}
        aria-label={t("What to do")}
        tabIndex={-1}
        className="@container overflow-hidden soft-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {ticket.cancellation ? (
          <CancelledNotice ticket={ticket} />
        ) : (
          <Answers answers={answers} />
        )}
        <TicketCheck ticket={ticket} work={checkWork} isWebOnly={isWebOnly} />
        <TicketHolds ticket={ticket} work={holdWork} now={now} />
        <TicketCorrections ticket={ticket} work={orderWork} />
        <ReopenPart work={lineWork} />
        <TicketPayment
          ticket={ticket}
          payment={payment}
          isTotalUncertain={
            orderWork.isUncertain || deliveryWork.isTotalUncertain
          }
        />
        <TicketCollection ticket={ticket} collection={collection} />
        <TicketDeparture
          ticket={ticket}
          membershipId={membershipId}
          departure={departure}
          isResultAsked={deliveryWork.openForm !== null}
        />
        <TicketDelivery ticket={ticket} work={deliveryWork} />
        {step ? (
          <NextStepBand
            step={step}
            isOnline={isOnline}
            lineWork={lineWork}
            payment={payment}
            collection={collection}
            departure={departure}
            delivery={deliveryWork}
          />
        ) : null}
      </section>
      <DeliveryPlan
        ticket={ticket}
        work={deliveryWork}
        shopName={shop.name}
        now={now}
        isFormOpen={isFormOpen}
        onOpen={closeEverything}
      />
      {ticket.messages.length > 0 ? (
        <TicketSection title={t("WhatsApp messages")} className="soft-card">
          <div className="px-4 py-4 lg:px-6">
            <TicketMessages ticket={ticket} now={now} />
          </div>
        </TicketSection>
      ) : null}
      <TicketServices
        ticket={ticket}
        work={lineWork}
        onReopen={(line) => {
          closeQuestions();
          lineWork.setReopening(line);
        }}
      />
      <TicketHistory
        ticket={ticket}
        now={now}
        membershipId={membershipId}
        canSeePhoto={isCounterStaff || isOwnerAtShop}
      >
        {isFormOpen ? null : (
          <TicketActions
            ticket={ticket}
            shopName={shop.name}
            holdWork={holdWork}
            orderWork={orderWork}
            deliveryWork={deliveryWork}
            onOpen={closeEverything}
          />
        )}
      </TicketHistory>
    </div>
  );
}
