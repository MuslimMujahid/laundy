import { getLanguage, t } from "@/lib/i18n";
import type {
  ServiceRate,
  ServiceUnit,
} from "@/lib/services/api/shop/shop.api";

const NUMBERS = {
  en: new Intl.NumberFormat("en-US"),
  id: new Intl.NumberFormat("id-ID"),
};

export const formatNumber = (value: number): string =>
  NUMBERS[getLanguage()].format(value);

/** Something that is taken off gets a minus in front, such as "−Rp5,400". */
export function formatRupiah(amountIdr: number): string {
  return `${amountIdr < 0 ? "−" : ""}Rp${formatNumber(Math.abs(amountIdr))}`;
}

/** What one unit is called behind a price, such as "Rp7,000/kg". */
export const nameUnit = (unit: ServiceUnit): string =>
  unit === "kg" ? "kg" : t("piece");

/** A saved quantity as staff would type it. `parseQuantity` reads it back. */
export function toQuantityText(quantity: number, unit: ServiceUnit): string {
  const text = String(unit === "kg" ? quantity / 100 : quantity);

  return getLanguage() === "id" ? text.replace(".", ",") : text;
}

export function formatQuantity(quantity: number, unit: ServiceUnit): string {
  if (unit === "kg") {
    return `${toQuantityText(quantity, unit)} kg`;
  }

  return quantity === 1
    ? t("1 piece")
    : t("{count} pieces", { count: quantity });
}

/**
 * Turns what staff typed into hundredths of a kilogram or whole pieces.
 * Returns null for anything that isn't a positive quantity of that precision;
 * it never rounds. A weight may have a dot or a comma, because the keys of a
 * phone in Indonesian only have a comma. Works on the text, because 1.15 * 100
 * isn't exactly 115.
 */
export function parseQuantity(text: string, unit: ServiceUnit): number | null {
  const pattern = unit === "kg" ? /^(\d+)(?:[.,](\d{1,2}))?$/ : /^(\d+)$/;
  const match = pattern.exec(text.trim());

  if (!match) {
    return null;
  }

  const [, whole, decimals = ""] = match;
  const digits = unit === "kg" ? whole + decimals.padEnd(2, "0") : whole;
  const quantity = Number(digits);

  return quantity > 0 && Number.isSafeInteger(quantity) ? quantity : null;
}

/** Far above any real price. The backend refuses more too. */
export const MAX_PRICE_IDR = 10_000_000;

/**
 * Turns a typed price into whole rupiah. Returns null for anything else. A dot
 * or comma can only separate thousands, because a rupiah has no smaller part.
 */
export function parsePrice(text: string): number | null {
  const digits = text.trim();

  if (!/^(\d+|\d{1,3}([.,]\d{3})+)$/.test(digits)) {
    return null;
  }

  const amountIdr = Number(digits.replace(/[.,]/g, ""));

  return amountIdr > 0 && amountIdr <= MAX_PRICE_IDR ? amountIdr : null;
}

/** The most that being brought can cost. The backend refuses more too. */
export const MAX_FEE_IDR = 1_000_000;

/** Like `parsePrice`, but it can also cost nothing. */
export function parseFee(text: string): number | null {
  const amountIdr = /^0+$/.test(text.trim()) ? 0 : parsePrice(text);

  return amountIdr !== null && amountIdr <= MAX_FEE_IDR ? amountIdr : null;
}

/** A preview of the line amount. The backend calculates the one it saves. */
export function previewAmount(
  quantity: number,
  rate: Pick<ServiceRate, "unit" | "amountIdr">,
): number {
  const product = quantity * rate.amountIdr;

  return rate.unit === "kg" ? Math.floor((product + 50) / 100) : product;
}
