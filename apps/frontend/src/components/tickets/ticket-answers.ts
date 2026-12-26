import { describeMethod } from "@/components/payments/payment-labels";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import { formatRupiah } from "@/lib/utils/pricing";
import { describePast } from "@/lib/utils/shop-time";

export type Answer = {
  question: string;
  result: "yes" | "not-yet" | "no" | "unknown";
  answer: string;
  /** Why, or what to do about it. */
  detail: string;
};

/** What this page knows that the ticket doesn't show. */
export type TicketDoubts = {
  isOnline: boolean;
  /** Whether a payment may have been recorded. */
  payment: boolean;
  /** Whether a collection may have been recorded. */
  collection: boolean;
  /** Whether someone else's collection counted, not the one from this page. */
  isCollectedByOthers: boolean;
  /** Whether these changes may have been saved. */
  line: boolean;
  hold: boolean;
  order: boolean;
};

type AnswerContext = {
  now: number;
  /** Whether this person settles holds here. */
  canSettle: boolean;
  doubts: TicketDoubts;
};

const READY = "Ready?";
const PAID = "Paid?";
const HAND_OVER = "Hand over?";

const unknown = (question: string, detail: string): Answer => ({
  question,
  result: "unknown",
  answer: "Not known yet",
  detail,
});

const wait = (detail: string): Answer => ({
  question: HAND_OVER,
  result: "no",
  answer: "No, wait",
  detail,
});

/** Who recorded it and when, or that an owner's check did. */
function describeRecord(
  { checks, timeZone }: Ticket,
  record: { actionId: string; staffName: string },
  at: string,
  now: number,
): string {
  return checks.some(({ actionId }) => actionId === record.actionId)
    ? `Recorded by ${record.staffName}'s check`
    : `${record.staffName} ${describePast(at, timeZone, now)}`;
}

function isReady(ticket: Ticket, { doubts }: AnswerContext): Answer {
  const { lines, recovery } = ticket;

  const left = lines
    .filter(({ progress }) => progress !== "ready")
    .map(({ label }) => label);

  if (recovery) {
    return unknown(
      READY,
      left.length > 0 ? "Not done in the backup" : "Done in the backup",
    );
  }

  if (left.length > 0) {
    return {
      question: READY,
      result: "not-yet",
      answer: "Not yet",
      detail: `${left.length} of ${lines.length} left: ${left.join(", ")}`,
    };
  }

  if (doubts.line) {
    return unknown(READY, "Check the last change first");
  }

  const done = {
    1: "The service is done",
    2: "Both services are done",
  }[lines.length];

  return {
    question: READY,
    result: "yes",
    answer: "Yes",
    detail: done ?? `All ${lines.length} services are done`,
  };
}

function isPaid(ticket: Ticket, { now, doubts }: AnswerContext): Answer {
  const { payment, recovery, totalIdr } = ticket;

  if (payment) {
    const record = describeRecord(ticket, payment, payment.recordedAt, now);

    return {
      question: PAID,
      result: "yes",
      answer: "Yes",
      detail: record.startsWith("Recorded")
        ? record
        : `${formatRupiah(payment.amountIdr)}${describeMethod(payment.method)} to ${record}`,
    };
  }

  if (recovery) {
    return unknown(PAID, "Not paid in the backup");
  }

  if (doubts.payment) {
    return unknown(PAID, "Check before asking again");
  }

  if (doubts.order) {
    return {
      ...unknown(PAID, "Check before taking money"),
      answer: "Total not known",
    };
  }

  return {
    question: PAID,
    result: "not-yet",
    answer: "Not yet",
    detail: `${formatRupiah(totalIdr)} to pay`,
  };
}

function canHandOver(
  ticket: Ticket,
  { now, canSettle, doubts }: AnswerContext,
): Answer {
  const { collection, recovery, holds, lines, payment } = ticket;

  if (collection && !doubts.isCollectedByOthers) {
    const record = describeRecord(
      ticket,
      collection,
      collection.collectedAt,
      now,
    );

    return {
      question: "Collected?",
      result: "yes",
      answer: "Yes",
      detail: record.startsWith("Recorded") ? record : `Confirmed by ${record}`,
    };
  }

  if (doubts.isCollectedByOthers) {
    return {
      question: HAND_OVER,
      result: "no",
      answer: "No",
      detail: collection
        ? `Collected already, ${describePast(collection.collectedAt, ticket.timeZone, now)}`
        : "Collected already",
    };
  }

  if (recovery) {
    return wait("An owner has to check it first");
  }

  if (doubts.collection) {
    return unknown(HAND_OVER, "Don't hand it over yet");
  }

  if (holds.some(({ resolution }) => !resolution)) {
    return {
      question: HAND_OVER,
      result: "no",
      answer: "No, on hold",
      detail: canSettle ? "Settle it below" : "The owner has to settle it",
    };
  }

  if (doubts.hold) {
    return unknown(HAND_OVER, "Check the hold first");
  }

  if (doubts.order || doubts.line) {
    return wait("Check the last change first");
  }

  const [left, ...others] = lines.filter(
    ({ progress }) => progress !== "ready",
  );

  if (left) {
    return wait(
      others.length > 0
        ? "Finish the services first"
        : `Finish the ${left.label} first`,
    );
  }

  if (!payment) {
    return wait(
      doubts.payment ? "Check the payment first" : "Take the payment first",
    );
  }

  return doubts.isOnline
    ? {
        question: HAND_OVER,
        result: "yes",
        answer: "Yes",
        detail: "Compare the number first",
      }
    : wait("Wait for the connection first");
}

/** Whether an order can go home, in three answers. */
export function getAnswers(ticket: Ticket, context: AnswerContext): Answer[] {
  return [
    isReady(ticket, context),
    isPaid(ticket, context),
    canHandOver(ticket, context),
  ];
}
