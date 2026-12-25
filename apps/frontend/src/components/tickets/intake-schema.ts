import { z } from "zod";
import type { ServiceRate } from "@/lib/services/api/shop/shop.api";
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

export function createIntakeSchema(services: ServiceRate[], timeZone: string) {
  return z
    .object({
      customerName: z.string().trim().min(1, "Enter the customer's name"),
      customerPhone: z.string().trim(),
      promisedAt: z.string(),
      quantities: z.record(z.string(), z.string()),
    })
    .superRefine(({ promisedAt, quantities }, context) => {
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
        if (parseQuantity(quantities[serviceId] ?? "", unit) === null) {
          context.addIssue({
            code: "custom",
            path: ["quantities", serviceId],
            message:
              unit === "kg"
                ? "Enter a weight above 0 with at most 2 decimals, such as 2.5"
                : "Enter a whole number of pieces above 0",
          });
        }
      }
    });
}
