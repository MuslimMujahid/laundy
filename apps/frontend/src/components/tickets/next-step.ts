import type {
  Ticket,
  TicketLine,
} from "@/lib/services/api/tickets/tickets.api";
import { formatRupiah } from "@/lib/utils/pricing";
import { describeLateness, describeDayAndTime } from "@/lib/utils/shop-time";

export type NextStep = {
  title: string;
  detail: string;
} & (
  | { kind: "service"; line: TicketLine }
  | { kind: "payment" }
  | { kind: "collection" }
);

type NextStepContext = {
  now: number;
  isOnline: boolean;
  /** Whether payments and collections are recorded in this app here. */
  isWebOnly: boolean;
};

const DISCONNECTED = "Disconnected";

const PAID_ON_PHONE = "Payments are recorded on this shop's designated phone.";

function describeOthers(count: number): string {
  if (count === 1) {
    return "The other service is ready.";
  }

  return `The other ${count === 2 ? "two" : count} services are ready.`;
}

function toServiceStep(
  { lines, promisedAt, timeZone, payment }: Ticket,
  line: TicketLine,
  { now, isOnline, isWebOnly }: NextStepContext,
): NextStep {
  const leftCount = lines.filter(({ progress }) => progress !== "ready").length;
  const lateMs = now - Date.parse(promisedAt);

  function describe(): string {
    if (lateMs >= 60_000) {
      return `This order is ${describeLateness(lateMs)}.`;
    }

    if (lines.length === 1) {
      return `Promised for ${describeDayAndTime(promisedAt, timeZone, now)}.`;
    }

    return leftCount === 1
      ? describeOthers(lines.length - 1)
      : `${leftCount} of ${lines.length} services are left.`;
  }

  // Customers may pay before their laundry is ready, but not here.
  const paymentNote = payment || isWebOnly ? "" : ` ${PAID_ON_PHONE}`;
  const verb = line.progress === "received" ? "start" : "finish";

  return isOnline
    ? {
        kind: "service",
        line,
        title: `Next: ${verb} the ${line.label}`,
        detail: `${describe()}${paymentNote}`,
      }
    : {
        kind: "service",
        line,
        title: DISCONNECTED,
        detail: "Nothing can be changed until the connection is back.",
      };
}

function toPaymentStep(
  { totalIdr }: Ticket,
  { isOnline, isWebOnly }: NextStepContext,
): NextStep {
  if (!isOnline) {
    return {
      kind: "payment",
      title: DISCONNECTED,
      detail: "No payment can be recorded until the connection is back.",
    };
  }

  return {
    kind: "payment",
    title: "Next: take the payment",
    detail: isWebOnly
      ? `The customer pays the whole amount, ${formatRupiah(totalIdr)}.`
      : PAID_ON_PHONE,
  };
}

function toCollectionStep(
  { holds }: Ticket,
  { isOnline, isWebOnly }: NextStepContext,
): NextStep {
  if (!isOnline) {
    return {
      kind: "collection",
      title: DISCONNECTED,
      detail:
        "No collection can be confirmed until the connection is back. Don't hand over the laundry yet.",
    };
  }

  const hasLostTicket = holds.some(({ kind }) => kind === "lost_ticket");

  const comparison = hasLostTicket
    ? "The customer has no ticket. Compare the bag with the accepted proof first."
    : "Compare the bag with the customer's ticket first.";

  return {
    kind: "collection",
    title: "Next: hand over the laundry",
    detail: isWebOnly
      ? comparison
      : "Collections are confirmed on this shop's designated phone.",
  };
}

/** The one thing to do now with a ticket. Null if nothing is left to do. */
export function getNextStep(
  ticket: Ticket,
  context: NextStepContext,
): NextStep | null {
  const { lines, payment, collection, cancellation, recovery, holds } = ticket;

  if (cancellation || collection || recovery) {
    return null;
  }

  // What someone has started comes before what nobody has.
  const line =
    lines.find(({ progress }) => progress === "in_progress") ??
    lines.find(({ progress }) => progress === "received");

  if (line) {
    return toServiceStep(ticket, line, context);
  }

  if (!payment) {
    return toPaymentStep(ticket, context);
  }

  // The hold says by itself what has to happen first.
  return holds.some(({ resolution }) => !resolution)
    ? null
    : toCollectionStep(ticket, context);
}
