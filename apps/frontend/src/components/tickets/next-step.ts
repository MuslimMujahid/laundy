import { t } from "@/lib/i18n";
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

const describePaidOnPhone = () =>
  t("Payments are recorded on this shop's designated phone.");

function describeOthers(count: number): string {
  if (count === 1) {
    return t("The other service is ready.");
  }

  return count === 2
    ? t("The other two services are ready.")
    : t("The other {count} services are ready.", { count });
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
      return t("This order is {late}.", { late: describeLateness(lateMs) });
    }

    if (lines.length === 1) {
      return t("Promised for {time}.", {
        time: describeDayAndTime(promisedAt, timeZone, now),
      });
    }

    return leftCount === 1
      ? describeOthers(lines.length - 1)
      : t("{left} of {total} services are left.", {
          left: leftCount,
          total: lines.length,
        });
  }

  // Customers may pay before their laundry is ready, but not here.
  const paymentNote = payment || isWebOnly ? "" : ` ${describePaidOnPhone()}`;
  const service = line.label;

  return isOnline
    ? {
        kind: "service",
        line,
        title:
          line.progress === "received"
            ? t("Next: start the {service}", { service })
            : t("Next: finish the {service}", { service }),
        detail: `${describe()}${paymentNote}`,
      }
    : {
        kind: "service",
        line,
        title: t("Disconnected"),
        detail: t("Nothing can be changed until the connection is back."),
      };
}

function toPaymentStep(
  { totalIdr }: Ticket,
  { isOnline, isWebOnly }: NextStepContext,
): NextStep {
  if (!isOnline) {
    return {
      kind: "payment",
      title: t("Disconnected"),
      detail: t("No payment can be recorded until the connection is back."),
    };
  }

  return {
    kind: "payment",
    title: t("Next: take the payment"),
    detail: isWebOnly
      ? t("The customer pays the whole amount, {amount}.", {
          amount: formatRupiah(totalIdr),
        })
      : describePaidOnPhone(),
  };
}

function toCollectionStep(
  { holds }: Ticket,
  { isOnline, isWebOnly }: NextStepContext,
): NextStep {
  if (!isOnline) {
    return {
      kind: "collection",
      title: t("Disconnected"),
      detail: t(
        "No collection can be confirmed until the connection is back. Don't hand over the laundry yet.",
      ),
    };
  }

  const hasLostTicket = holds.some(({ kind }) => kind === "lost_ticket");

  const comparison = hasLostTicket
    ? t(
        "The customer has no ticket. Compare the bag with the accepted proof first.",
      )
    : t("Compare the bag with the customer's ticket first.");

  return {
    kind: "collection",
    title: t("Next: hand over the laundry"),
    detail: isWebOnly
      ? comparison
      : t("Collections are confirmed on this shop's designated phone."),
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
