import { z } from "zod";
import { t, textKey } from "@/lib/i18n";
import type { ShopTexts } from "@/lib/services/api/shop-details/shop-details.api";
import { formatNumber } from "@/lib/utils/pricing";

export type DetailsInput = Record<keyof ShopTexts, string>;

/** The same clean-up as in the backend, so that the example shows its result. */
const toLines = (text: string): string =>
  text
    .normalize()
    .split(/\r\n|\r|\n/)
    .map((line) => line.trim().replace(/\s+/g, " "))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const countLines = (text: string) => text.split("\n").length;

const text = (maxLength: number, maxLines: number) =>
  z
    .string()
    .transform(toLines)
    .superRefine((value, context) => {
      if (value.length > maxLength) {
        context.addIssue({
          code: "custom",
          message: t("Use at most {most} characters. Now it has {count}", {
            most: formatNumber(maxLength),
            count: formatNumber(value.length),
          }),
        });
      } else if (countLines(value) > maxLines) {
        context.addIssue({
          code: "custom",
          message: t("Use at most {most} lines. Now it has {count}", {
            most: maxLines,
            count: countLines(value),
          }),
        });
      }
    });

/** The backend has the same limits. */
export const detailsSchema = z.object({
  address: text(200, 4),
  phone: text(60, 1).refine(
    (value) => value === "" || value.replace(/\D/g, "").length >= 5,
    textKey("Enter a phone number, or leave this empty"),
  ),
  terms: text(1000, 20),
});

export const toInput = ({
  address,
  phone,
  terms,
}: ShopTexts): DetailsInput => ({
  address: address ?? "",
  phone: phone ?? "",
  terms: terms ?? "",
});

/** What a nota would show, also of a text that can't be saved. */
export const toTexts = ({
  address,
  phone,
  terms,
}: DetailsInput): ShopTexts => ({
  address: toLines(address) || null,
  phone: toLines(phone) || null,
  terms: toLines(terms) || null,
});

export const areSame = (first: ShopTexts, second: ShopTexts): boolean =>
  first.address === second.address &&
  first.phone === second.phone &&
  first.terms === second.terms;
