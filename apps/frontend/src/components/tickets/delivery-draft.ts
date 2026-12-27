import type { z } from "zod";
import { t, textKey } from "@/lib/i18n";
import type { DeliveryFee } from "@/lib/services/api/delivery/delivery.api";
import type { DeliveryInput } from "@/lib/services/api/tickets/tickets.api";
import { formatShopTime, shopTimeToInstant } from "@/lib/utils/shop-time";

/** What staff filled in about how an order gets to the customer. */
export type DeliveryDraft = {
  how: "collect" | "deliver";
  address: string;
  note: string;
  /** Such as "2026-12-27T17:00", on the shop's clock. */
  deliverAt: string;
  /** Empty for none. One that isn't offered any more counts as none. */
  feeId: string;
};

export const NO_DELIVERY: DeliveryDraft = {
  how: "collect",
  address: "",
  note: "",
  deliverAt: "",
  feeId: "",
};

/** Null as well if the shop doesn't deliver. The only fee needs no choice. */
export function findFee(
  { how, feeId }: DeliveryDraft,
  fees: DeliveryFee[] | null,
): DeliveryFee | null {
  if (how === "collect" || !fees) {
    return null;
  }

  return fees.length === 1
    ? (fees[0] ?? null)
    : (fees.find(({ id }) => id === feeId) ?? null);
}

type DeliveryRules = {
  fees: DeliveryFee[] | null;
  timeZone: string;
  /** When the laundry will be finished. Null if it is, or nobody knows. */
  finishedAt: Date | null;
  /** The time that it already has. It may stay, even if it has passed. */
  current?: string;
};

/** Refuses a delivery that isn't complete, or that can't be kept. */
export function addDeliveryIssues(
  context: Pick<z.RefinementCtx, "addIssue">,
  draft: DeliveryDraft,
  { fees, timeZone, finishedAt, current }: DeliveryRules,
): void {
  if (draft.how === "collect") {
    return;
  }

  const refuse = (field: keyof DeliveryDraft, message: string) =>
    context.addIssue({ code: "custom", path: ["delivery", field], message });

  const address = draft.address.trim();

  if (!address) {
    refuse("address", textKey("Enter the address"));
  } else if (address.length > 300) {
    refuse("address", textKey("Use at most 300 characters"));
  }

  if (draft.note.trim().length > 200) {
    refuse("note", textKey("Use at most 200 characters"));
  }

  if (findFee(draft, fees) === null) {
    refuse("feeId", textKey("Choose what the delivery costs"));
  }

  if (draft.deliverAt === current) {
    return;
  }

  const deliverAt = shopTimeToInstant(draft.deliverAt, timeZone);

  if (!deliverAt) {
    refuse("deliverAt", textKey("Enter a date and time"));
  } else if (deliverAt.getTime() <= Date.now()) {
    refuse("deliverAt", textKey("Choose a time later than now"));
  } else if (finishedAt && deliverAt < finishedAt) {
    refuse(
      "deliverAt",
      t("The laundry is only finished at {time}. Choose a later time", {
        time: formatShopTime(finishedAt.toISOString(), timeZone),
      }),
    );
  }
}

/** What to send. Null if the customer collects it, or if it isn't complete. */
export function toDeliveryInput(
  draft: DeliveryDraft,
  fees: DeliveryFee[] | null,
  timeZone: string,
): DeliveryInput | null {
  const fee = findFee(draft, fees);
  const deliverAt = shopTimeToInstant(draft.deliverAt, timeZone);

  return fee && deliverAt
    ? {
        address: draft.address.trim(),
        note: draft.note.trim() || undefined,
        deliverAt: deliverAt.toISOString(),
        feeId: fee.id,
      }
    : null;
}
