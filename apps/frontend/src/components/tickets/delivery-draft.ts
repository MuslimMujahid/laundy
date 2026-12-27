import type { z } from "zod";
import { t, textKey } from "@/lib/i18n";
import type { DeliveryFee } from "@/lib/services/api/delivery/delivery.api";
import type { DeliveryInput } from "@/lib/services/api/tickets/tickets.api";
import { formatShopTime, shopTimeToInstant } from "@/lib/utils/shop-time";

/** What staff filled in about where to go and when. */
export type VisitDraft = {
  address: string;
  note: string;
  /** Such as "2026-12-27T17:00", on the shop's clock. */
  at: string;
};

export const NO_VISIT: VisitDraft = { address: "", note: "", at: "" };

/** What staff filled in about how an order gets to the customer. */
export type DeliveryDraft = VisitDraft & {
  how: "collect" | "deliver";
  /** Empty for none. One that isn't offered any more counts as none. */
  feeId: string;
};

export const NO_DELIVERY: DeliveryDraft = {
  ...NO_VISIT,
  how: "collect",
  feeId: "",
};

/** What an order can pay to travel. */
export type TravelFees = {
  /** Null if the shop doesn't deliver. This also pays for fetching it. */
  deliveryFees: DeliveryFee[] | null;
  /** Without a delivery. Empty for laundry that wasn't fetched. */
  pickupFees: DeliveryFee[];
};

/** The owner may have stopped deliveries after staff chose one. */
export const isDelivered = (
  { how }: Pick<DeliveryDraft, "how">,
  { deliveryFees }: Pick<TravelFees, "deliveryFees">,
): boolean => how === "deliver" && deliveryFees !== null;

export const listFeesFor = (
  draft: Pick<DeliveryDraft, "how">,
  fees: TravelFees,
): DeliveryFee[] =>
  isDelivered(draft, fees) ? (fees.deliveryFees ?? []) : fees.pickupFees;

/** Null for none, and until staff choose one. The only fee needs no choice. */
export function findFee(
  draft: Pick<DeliveryDraft, "how" | "feeId">,
  travelFees: TravelFees,
): DeliveryFee | null {
  const fees = listFeesFor(draft, travelFees);

  return fees.length === 1
    ? (fees[0] ?? null)
    : (fees.find(({ id }) => id === draft.feeId) ?? null);
}

type Issues = Pick<z.RefinementCtx, "addIssue">;

type VisitRules = {
  /** The name of the fields in the form. */
  path: string;
  timeZone: string;
  /** When the laundry will be finished. Null if it is, or nobody knows. */
  finishedAt: Date | null;
  /** The time that it already has. It may stay, even if it has passed. */
  current?: string;
};

/** Refuses a visit that isn't complete, or that can't be kept. */
export function addVisitIssues(
  context: Issues,
  draft: VisitDraft,
  { path, timeZone, finishedAt, current }: VisitRules,
): void {
  const refuse = (field: keyof VisitDraft, message: string) =>
    context.addIssue({ code: "custom", path: [path, field], message });

  const address = draft.address.trim();

  if (!address) {
    refuse("address", textKey("Enter the address"));
  } else if (address.length > 300) {
    refuse("address", textKey("Use at most 300 characters"));
  }

  if (draft.note.trim().length > 200) {
    refuse("note", textKey("Use at most 200 characters"));
  }

  if (draft.at === current) {
    return;
  }

  const at = shopTimeToInstant(draft.at, timeZone);

  if (!at) {
    refuse("at", textKey("Enter a date and time"));
  } else if (at.getTime() <= Date.now()) {
    refuse("at", textKey("Choose a time later than now"));
  } else if (finishedAt && at < finishedAt) {
    refuse(
      "at",
      t("The laundry is only finished at {time}. Choose a later time", {
        time: formatShopTime(finishedAt.toISOString(), timeZone),
      }),
    );
  }
}

/** Refuses a delivery that isn't complete, and any travel without a fee. */
export function addDeliveryIssues(
  context: Issues,
  draft: DeliveryDraft,
  {
    fees,
    ...rules
  }: Omit<VisitRules, "path"> & {
    fees: TravelFees;
  },
): void {
  const isDelivery = isDelivered(draft, fees);

  if (isDelivery) {
    addVisitIssues(context, draft, { ...rules, path: "delivery" });
  }

  const needsFee = isDelivery || fees.pickupFees.length > 0;

  if (needsFee && findFee(draft, fees) === null) {
    context.addIssue({
      code: "custom",
      path: ["delivery", "feeId"],
      message: isDelivery
        ? textKey("Choose what the delivery costs")
        : textKey("Choose what the pickup costs"),
    });
  }
}

/** What to send. Null if the customer collects it, or if it isn't complete. */
export function toDeliveryInput(
  draft: DeliveryDraft,
  fees: TravelFees,
  timeZone: string,
): DeliveryInput | null {
  const fee = findFee(draft, fees);
  const deliverAt = shopTimeToInstant(draft.at, timeZone);

  return isDelivered(draft, fees) && fee && deliverAt
    ? {
        address: draft.address.trim(),
        note: draft.note.trim() || undefined,
        deliverAt: deliverAt.toISOString(),
        feeId: fee.id,
      }
    : null;
}
