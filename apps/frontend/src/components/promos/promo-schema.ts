import { z } from "zod";
import type { CreatePromoVariables } from "@/lib/services/api/promos/promos.api";
import { formatRupiah, MAX_PRICE_IDR, parsePrice } from "@/lib/utils/pricing";

export type PromoInput = {
  name: string;
  kind: "percent" | "amount" | null;
  /** What the owner typed for the percentage or the amount. */
  value: string;
  scope: "order" | "services" | null;
  serviceIds: string[];
  minimum: string;
  /** Such as "2026-12-28", or empty. */
  firstDay: string;
  lastDay: string;
};

export type PromoValues = Omit<
  CreatePromoVariables,
  "actionId" | "membershipId"
>;

export const EMPTY_PROMO: PromoInput = {
  name: "",
  kind: null,
  value: "",
  scope: null,
  serviceIds: [],
  minimum: "",
  firstDay: "",
  lastDay: "",
};

function parsePercent(text: string): number | null {
  const percent = /^\d{1,3}$/.test(text.trim()) ? Number(text) : 0;

  return percent >= 1 && percent <= 100 ? percent : null;
}

/** By the shop's calendar, on which `today` is a day such as "2026-12-28". */
export const createPromoSchema = (today: string) =>
  z
    .object({
      name: z
        .string()
        .trim()
        .min(1, "Give the promo a name")
        .max(60, "Use at most 60 characters"),
      kind: z.enum(["percent", "amount"], { error: "Choose one" }).nullable(),
      value: z.string(),
      scope: z.enum(["order", "services"], { error: "Choose one" }).nullable(),
      serviceIds: z.array(z.string()),
      minimum: z.string().trim(),
      firstDay: z.string(),
      lastDay: z.string(),
    })
    .superRefine((input, context) => {
      const refuse = (field: keyof PromoInput, message: string) =>
        context.addIssue({ code: "custom", path: [field], message });

      if (input.kind === null) {
        refuse("kind", "Choose one");
      }

      if (input.kind === "percent" && parsePercent(input.value) === null) {
        refuse("value", "Enter a whole number from 1 to 100");
      }

      if (input.kind === "amount" && parsePrice(input.value) === null) {
        refuse(
          "value",
          `Enter whole rupiah, from 1 to ${formatRupiah(MAX_PRICE_IDR).slice(2)}`,
        );
      }

      if (input.scope === null) {
        refuse("scope", "Choose one");
      }

      if (input.scope === "services" && input.serviceIds.length === 0) {
        refuse("serviceIds", "Choose at least one service");
      }

      if (input.minimum && parsePrice(input.minimum) === null) {
        refuse("minimum", "Enter whole rupiah, or leave it empty");
      }

      if (input.lastDay && input.lastDay < today) {
        refuse("lastDay", "This day has already passed");
      } else if (input.lastDay && input.lastDay < input.firstDay) {
        refuse("lastDay", "This is before the first day");
      }
    });

/** For input that the schema has accepted. */
export function toPromoValues(input: PromoInput): PromoValues {
  return {
    name: input.name.trim(),
    ...(input.kind === "percent"
      ? { percent: parsePercent(input.value) ?? undefined }
      : { amountIdr: parsePrice(input.value) ?? undefined }),
    minimumIdr: parsePrice(input.minimum) ?? undefined,
    serviceIds: input.scope === "services" ? input.serviceIds : [],
    firstDay: input.firstDay || undefined,
    lastDay: input.lastDay || undefined,
  };
}
