import type {
  ServiceRate,
  ServiceUnit,
} from "@/lib/services/api/shop/shop.api";

const rupiah = new Intl.NumberFormat("en-US");

export function formatRupiah(amountIdr: number): string {
  return `Rp${rupiah.format(amountIdr)}`;
}

/** A saved quantity as staff would type it. `parseQuantity` reads it back. */
export function toQuantityText(quantity: number, unit: ServiceUnit): string {
  return String(unit === "kg" ? quantity / 100 : quantity);
}

export function formatQuantity(quantity: number, unit: ServiceUnit): string {
  if (unit === "kg") {
    return `${toQuantityText(quantity, unit)} kg`;
  }

  return quantity === 1 ? "1 piece" : `${quantity} pieces`;
}

/**
 * Turns what staff typed into hundredths of a kilogram or whole pieces.
 * Returns null for anything that isn't a positive quantity of that precision;
 * it never rounds. Works on the text, because 1.15 * 100 isn't exactly 115.
 */
export function parseQuantity(text: string, unit: ServiceUnit): number | null {
  const pattern = unit === "kg" ? /^(\d+)(?:\.(\d{1,2}))?$/ : /^(\d+)$/;
  const match = pattern.exec(text.trim());

  if (!match) {
    return null;
  }

  const [, whole, decimals = ""] = match;
  const digits = unit === "kg" ? whole + decimals.padEnd(2, "0") : whole;
  const quantity = Number(digits);

  return quantity > 0 && Number.isSafeInteger(quantity) ? quantity : null;
}

/** A preview of the line amount. The backend calculates the one it saves. */
export function previewAmount(
  quantity: number,
  rate: Pick<ServiceRate, "unit" | "amountIdr">,
): number {
  const product = quantity * rate.amountIdr;

  return rate.unit === "kg" ? Math.floor((product + 50) / 100) : product;
}
