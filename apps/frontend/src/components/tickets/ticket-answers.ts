import { describeMethod } from "@/components/payments/payment-labels";
import { t } from "@/lib/i18n";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import { findDelivered, findOpenTrip } from "./trips";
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
  /** Whether a departure may have been recorded. */
  departure: boolean;
  /** Whether a change to the delivery may have been saved. */
  delivery: boolean;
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

const unknown = (question: string, detail: string): Answer => ({
  question,
  result: "unknown",
  answer: t("Not known yet"),
  detail,
});

const wait = (question: string, detail: string): Answer => ({
  question,
  result: "no",
  answer: t("No, wait"),
  detail,
});

/** Who recorded it and when, or that an owner's check did. */
function describeRecord(
  { checks, timeZone }: Ticket,
  record: { actionId: string; staffName: string },
  at: string,
  now: number,
  describe: (record: string) => string,
): string {
  return checks.some(({ actionId }) => actionId === record.actionId)
    ? t("Recorded by {name}'s check", { name: record.staffName })
    : describe(`${record.staffName} ${describePast(at, timeZone, now)}`);
}

function isReady(ticket: Ticket, { doubts }: AnswerContext): Answer {
  const { lines, recovery } = ticket;

  const left = lines
    .filter(({ progress }) => progress !== "ready")
    .map(({ label }) => label);

  if (recovery) {
    return unknown(
      t("Ready?"),
      left.length > 0 ? t("Not done in the backup") : t("Done in the backup"),
    );
  }

  if (left.length > 0) {
    return {
      question: t("Ready?"),
      result: "not-yet",
      answer: t("Not yet"),
      detail: t("{count} of {total} left: {services}", {
        count: left.length,
        total: lines.length,
        services: left.join(", "),
      }),
    };
  }

  if (doubts.line) {
    return unknown(t("Ready?"), t("Check the last change first"));
  }

  const done = {
    1: t("The service is done"),
    2: t("Both services are done"),
  }[lines.length];

  return {
    question: t("Ready?"),
    result: "yes",
    answer: t("Yes"),
    detail: done ?? t("All {count} services are done", { count: lines.length }),
  };
}

function isPaid(ticket: Ticket, { now, doubts }: AnswerContext): Answer {
  const { payment, recovery, totalIdr } = ticket;

  if (payment) {
    return {
      question: t("Paid?"),
      result: "yes",
      answer: t("Yes"),
      detail: describeRecord(
        ticket,
        payment,
        payment.recordedAt,
        now,
        (record) =>
          t("{amount}{how} to {record}", {
            amount: formatRupiah(payment.amountIdr),
            how: describeMethod(payment.method),
            record,
          }),
      ),
    };
  }

  if (recovery) {
    return unknown(t("Paid?"), t("Not paid in the backup"));
  }

  if (doubts.payment) {
    return unknown(t("Paid?"), t("Check before asking again"));
  }

  if (doubts.order || doubts.delivery) {
    return {
      ...unknown(t("Paid?"), t("Check before taking money")),
      answer: t("Total not known"),
    };
  }

  return {
    question: t("Paid?"),
    result: "not-yet",
    answer: t("Not yet"),
    detail: t("{amount} to pay", { amount: formatRupiah(totalIdr) }),
  };
}

function canHandOver(
  ticket: Ticket,
  { now, canSettle, doubts }: AnswerContext,
): Answer {
  const { collection, recovery, holds, lines, payment, delivery } = ticket;
  const question = delivery ? t("Send out?") : t("Hand over?");
  const trip = findDelivered(ticket);

  if (collection && trip) {
    return {
      question: t("Delivered?"),
      result: "yes",
      answer: t("Yes"),
      detail: describeRecord(
        ticket,
        collection,
        collection.collectedAt,
        now,
        (record) =>
          t("{receiver} received it, recorded by {record}", {
            receiver: trip.receivedBy ?? "",
            record,
          }),
      ),
    };
  }

  if (collection && !doubts.isCollectedByOthers) {
    return {
      question: t("Collected?"),
      result: "yes",
      answer: t("Yes"),
      detail: describeRecord(
        ticket,
        collection,
        collection.collectedAt,
        now,
        (record) => t("Confirmed by {record}", { record }),
      ),
    };
  }

  if (doubts.isCollectedByOthers) {
    return {
      question: t("Hand over?"),
      result: "no",
      answer: t("No"),
      detail: collection
        ? t("Collected already, {time}", {
            time: describePast(collection.collectedAt, ticket.timeZone, now),
          })
        : t("Collected already"),
    };
  }

  if (recovery) {
    return wait(question, t("An owner has to check it first"));
  }

  const isOnHold = holds.some(({ resolution }) => !resolution);
  const openTrip = findOpenTrip(ticket);

  if (openTrip) {
    return {
      question: t("Delivered?"),
      result: isOnHold ? "no" : "not-yet",
      answer: isOnHold ? t("No, on hold") : t("On its way"),
      detail: t("{name} took it {time}", {
        name: openTrip.courierName,
        time: describePast(openTrip.departedAt, ticket.timeZone, now),
      }),
    };
  }

  if (doubts.collection || doubts.departure) {
    return unknown(question, t("Don't hand it over yet"));
  }

  if (isOnHold) {
    return {
      question,
      result: "no",
      answer: t("No, on hold"),
      detail: canSettle
        ? t("Settle it below")
        : t("The owner has to settle it"),
    };
  }

  if (doubts.hold) {
    return unknown(question, t("Check the hold first"));
  }

  if (doubts.order || doubts.line || doubts.delivery) {
    return wait(question, t("Check the last change first"));
  }

  const [left, ...others] = lines.filter(
    ({ progress }) => progress !== "ready",
  );

  if (left) {
    return wait(
      question,
      others.length > 0
        ? t("Finish the services first")
        : t("Finish the {service} first", { service: left.label }),
    );
  }

  if (!payment) {
    return wait(
      question,
      doubts.payment
        ? t("Check the payment first")
        : t("Take the payment first"),
    );
  }

  return doubts.isOnline
    ? {
        question,
        result: "yes",
        answer: t("Yes"),
        detail: t("Compare the number first"),
      }
    : wait(question, t("Wait for the connection first"));
}

/** Whether an order can go home, in three answers. */
export function getAnswers(ticket: Ticket, context: AnswerContext): Answer[] {
  return [
    isReady(ticket, context),
    isPaid(ticket, context),
    canHandOver(ticket, context),
  ];
}
