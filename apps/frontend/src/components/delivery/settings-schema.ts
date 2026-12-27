import { z } from "zod";
import { t, textKey } from "@/lib/i18n";
import type { DeliverySettings } from "@/lib/services/api/delivery/delivery.api";
import { formatNumber, MAX_FEE_IDR, parseFee } from "@/lib/utils/pricing";

/** The backend refuses more too. */
export const MOST_FEES = 20;

export type FeeInput = {
  /** Only tells rows apart. */
  key: string;
  name: string;
  /** What the owner typed. */
  amount: string;
};

/** What the shop does besides the counter. Either needs a fee. */
type Offers = Pick<DeliverySettings, "offersDelivery" | "offersPickup">;

export type SettingsInput = Offers & { fees: FeeInput[] };

export type SettingsValues = Offers & {
  fees: { name: string; amountIdr: number }[];
};

export const needsFees = ({ offersDelivery, offersPickup }: Offers): boolean =>
  offersDelivery || offersPickup;

export const createFeeInput = (): FeeInput => ({
  key: crypto.randomUUID(),
  name: "",
  amount: "",
});

export const toInput = ({
  offersDelivery,
  offersPickup,
  fees,
}: DeliverySettings): SettingsInput => ({
  offersDelivery,
  offersPickup,
  fees: fees.map(({ id, name, amountIdr }) => ({
    key: id,
    name,
    amount: formatNumber(amountIdr),
  })),
});

const nameKey = (name: string) => name.trim().toLowerCase();

export const settingsSchema = z
  .object({
    offersDelivery: z.boolean(),
    offersPickup: z.boolean(),
    fees: z.array(
      z.object({ key: z.string(), name: z.string(), amount: z.string() }),
    ),
  })
  .superRefine(({ fees, ...offers }, context) => {
    // The fees don't show, and stay what they were.
    if (!needsFees(offers)) {
      return;
    }

    const refuse = (path: (string | number)[], message: string) =>
      context.addIssue({ code: "custom", path, message });

    if (fees.length === 0) {
      refuse(["fees"], textKey("Add at least one fee. It can be 0."));
    }

    fees.forEach(({ name, amount }, index) => {
      if (!name.trim()) {
        refuse(["fees", index, "name"], textKey("Give the fee a name"));
      } else if (name.trim().length > 60) {
        refuse(["fees", index, "name"], textKey("Use at most 60 characters"));
      } else if (
        fees
          .slice(0, index)
          .some((other) => nameKey(other.name) === nameKey(name))
      ) {
        refuse(
          ["fees", index, "name"],
          textKey("Another fee already has this name"),
        );
      }

      if (parseFee(amount) === null) {
        refuse(
          ["fees", index, "amount"],
          t("Enter whole rupiah from 0 to {most}", {
            most: formatNumber(MAX_FEE_IDR),
          }),
        );
      }
    });
  });

/** For input that the schema has accepted. */
export const toValues = (
  { fees, ...offers }: SettingsInput,
  saved: DeliverySettings,
): SettingsValues => ({
  ...offers,
  fees: needsFees(offers)
    ? fees.map(({ name, amount }) => ({
        name: name.trim(),
        amountIdr: parseFee(amount) ?? 0,
      }))
    : saved.fees.map(({ name, amountIdr }) => ({ name, amountIdr })),
});

/** Whether saving this would change nothing. */
export const areSame = (
  values: SettingsValues,
  { offersDelivery, offersPickup, fees }: DeliverySettings,
): boolean =>
  values.offersDelivery === offersDelivery &&
  values.offersPickup === offersPickup &&
  values.fees.length === fees.length &&
  values.fees.every(
    ({ name, amountIdr }, index) =>
      name === fees[index]?.name && amountIdr === fees[index].amountIdr,
  );
