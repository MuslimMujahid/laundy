import { z } from "zod";
import type {
  ServiceRate,
  ServiceUnit,
} from "@/lib/services/api/shop/shop.api";
import { parseQuantity } from "@/lib/utils/pricing";
import { shopTimeToInstant } from "@/lib/utils/shop-time";
import { toWhatsappNumber } from "@/lib/utils/whatsapp-number";

export type IntakeInput = {
  customerName: string;
  customerPhone: string;
  /** The customer agreed to WhatsApp messages. */
  whatsappUpdates: boolean;
  /** Such as "2026-12-27T17:00", on the shop's clock. */
  promisedAt: string;
  /** What staff typed for each service ID. Blank means not ordered. */
  quantities: Record<string, string>;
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
        ? "Choose a time later than now"
        : "Enter a date and time",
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
          ? "Enter a weight above 0 with at most 2 decimals, such as 2.5"
          : "Enter a whole number of pieces above 0",
    });
  }
}

export function createIntakeSchema(services: ServiceRate[], timeZone: string) {
  return z
    .object({
      customerName: z.string().trim().min(1, "Enter the customer's name"),
      customerPhone: z.string().trim(),
      whatsappUpdates: z.boolean(),
      promisedAt: z.string(),
      quantities: z.record(z.string(), z.string()),
    })
    .superRefine(({ promisedAt, quantities, ...customer }, context) => {
      if (
        customer.whatsappUpdates &&
        !toWhatsappNumber(customer.customerPhone)
      ) {
        context.addIssue({
          code: "custom",
          path: ["customerPhone"],
          message:
            "Enter a mobile number for WhatsApp, such as 0812 3456 7890, or untick the messages",
        });
      }

      addPromiseIssue(context, promisedAt, timeZone);

      const ordered = services.filter(({ serviceId }) =>
        quantities[serviceId]?.trim(),
      );

      if (ordered.length === 0) {
        context.addIssue({
          code: "custom",
          path: ["quantities"],
          message: "Enter a quantity for at least one service",
        });
      }

      for (const { serviceId, unit } of ordered) {
        addQuantityIssue(context, serviceId, quantities[serviceId], unit);
      }
    });
}
