import { z } from "zod";
import { t, textKey } from "@/lib/i18n";
import type {
  CurrentRates,
  ServiceUnit,
} from "@/lib/services/api/shop/shop.api";
import { readEvidence } from "@/components/payments/payment-evidence";
import { PAYMENT_METHODS } from "@/lib/services/api/tickets/tickets.api";
import { parseQuantity } from "@/lib/utils/pricing";
import { whyNoDiscount } from "@/lib/utils/promo";
import { shopTimeToInstant } from "@/lib/utils/shop-time";
import { toWhatsappNumber } from "@/lib/utils/whatsapp-number";
import type { PaymentDraft } from "./payment-time";
import { addDeliveryIssues, type DeliveryDraft } from "./delivery-draft";
import { priceOrder } from "./priced-order";

export type IntakeInput = {
  customerName: string;
  customerPhone: string;
  /** The customer agreed to WhatsApp messages. */
  whatsappUpdates: boolean;
  /** Such as "2026-12-27T17:00", on the shop's clock. */
  promisedAt: string;
  /** What staff typed for each service ID. Blank means not ordered. */
  quantities: Record<string, string>;
  /** Empty for no promo. One that can't be given any more counts as none. */
  promoId: string;
  delivery: DeliveryDraft;
  payment: PaymentDraft;
};

type Issues = Pick<z.RefinementCtx, "addIssue">;

/** Refuses a promise that is missing or not in the future. */
export function addPromiseIssue(
  context: Issues,
  promisedAt: string,
  timeZone: string,
): void {
  const instant = shopTimeToInstant(promisedAt, timeZone);

  if (!instant || instant.getTime() <= Date.now()) {
    context.addIssue({
      code: "custom",
      path: ["promisedAt"],
      message: instant
        ? textKey("Choose a time later than now")
        : textKey("Enter a date and time"),
    });
  }
}

/** Refuses a quantity that can't be saved exactly as typed. */
export function addQuantityIssue(
  context: Issues,
  id: string,
  text: string | undefined,
  unit: ServiceUnit,
): void {
  if (parseQuantity(text ?? "", unit) === null) {
    context.addIssue({
      code: "custom",
      path: ["quantities", id],
      message:
        unit === "kg"
          ? textKey(
              "Enter a weight above 0 with at most 2 decimals, such as 2.5",
            )
          : textKey("Enter a whole number of pieces above 0"),
    });
  }
}

/** Refuses a payment that isn't complete, and no answer at all. */
function addPaymentIssue(context: Issues, payment: PaymentDraft): void {
  const message =
    payment.when === null
      ? textKey("Ask the customer, then choose one")
      : payment.when === "now"
        ? readEvidence(payment).missing
        : null;

  if (message !== null) {
    context.addIssue({ code: "custom", path: ["payment"], message });
  }
}

type IntakeSchemaOptions = {
  rates: CurrentRates;
  timeZone: string;
  /** Whether this app records payments at this shop. */
  takesPayments: boolean;
};

export function createIntakeSchema({
  rates,
  timeZone,
  takesPayments,
}: IntakeSchemaOptions) {
  return z
    .object({
      customerName: z
        .string()
        .trim()
        .min(1, textKey("Enter the customer's name")),
      customerPhone: z.string().trim(),
      whatsappUpdates: z.boolean(),
      promisedAt: z.string(),
      quantities: z.record(z.string(), z.string()),
      promoId: z.string(),
      delivery: z.object({
        how: z.enum(["collect", "deliver"]),
        address: z.string(),
        note: z.string(),
        deliverAt: z.string(),
        feeId: z.string(),
      }),
      payment: z.object({
        when: z.enum(["now", "later"]).nullable(),
        method: z.enum(PAYMENT_METHODS).nullable(),
        photo: z.string().nullable(),
        missingPhotoReason: z.string().nullable(),
      }),
    })
    .superRefine((input, context) => {
      const { promisedAt, quantities, payment, delivery, ...rest } = input;

      const isDelivery =
        delivery.how === "deliver" && rates.deliveryFees !== null;

      if (rest.whatsappUpdates && !toWhatsappNumber(rest.customerPhone)) {
        context.addIssue({
          code: "custom",
          path: ["customerPhone"],
          message: textKey(
            "Enter a mobile number for WhatsApp, such as 0812 3456 7890, or untick the messages",
          ),
        });
      } else if (isDelivery && !rest.customerPhone) {
        context.addIssue({
          code: "custom",
          path: ["customerPhone"],
          message: textKey("Enter a phone number for the delivery"),
        });
      }

      addPromiseIssue(context, promisedAt, timeZone);

      if (isDelivery) {
        addDeliveryIssues(context, delivery, {
          fees: rates.deliveryFees,
          timeZone,
          finishedAt: shopTimeToInstant(promisedAt, timeZone),
        });
      }

      const ordered = rates.services.filter(({ serviceId }) =>
        quantities[serviceId]?.trim(),
      );

      if (ordered.length === 0) {
        context.addIssue({
          code: "custom",
          path: ["quantities"],
          message: textKey("Enter a quantity for at least one service"),
        });
      }

      for (const { serviceId, unit } of ordered) {
        addQuantityIssue(context, serviceId, quantities[serviceId], unit);
      }

      const { lines, discount } = priceOrder(input, rates);
      const reason = discount && whyNoDiscount(discount.promo, lines);

      // Without services, the error above says what to do.
      if (reason && lines.length > 0) {
        context.addIssue({
          code: "custom",
          path: ["promoId"],
          message: t(
            "{promo} doesn't fit this order. Choose another one, or no promo",
            { promo: discount.promo.name },
          ),
        });
      }

      if (takesPayments) {
        addPaymentIssue(context, payment);
      }
    });
}
