import { z } from "zod";
import type {
  ServiceRate,
  ServiceUnit,
} from "@/lib/services/api/shop/shop.api";
import { parseQuantity } from "@/lib/utils/pricing";
import { shopTimeToInstant } from "@/lib/utils/shop-time";

export type IntakeInput = {
  customerName: string;
  customerPhone: string;
  /** The value of a `datetime-local` input, on the shop's clock. */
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
      promisedAt: z.string(),
      quantities: z.record(z.string(), z.string()),
    })
    .superRefine(({ promisedAt, quantities }, context) => {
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
