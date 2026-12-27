import type { ServiceUnit } from "@/lib/services/api/shop/shop.api";

/** How a customer reads it. Everything for staff is formatted in English. */
const number = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });

/** For example "Rp54.000". */
export const formatNotaRupiah = (amountIdr: number): string =>
  `${amountIdr < 0 ? "-" : ""}Rp${number.format(Math.abs(amountIdr))}`;

/** For example "3,5 kg" or "2 pcs". */
export const formatNotaQuantity = (
  quantity: number,
  unit: ServiceUnit,
): string =>
  unit === "kg"
    ? `${number.format(quantity / 100)} kg`
    : `${number.format(quantity)} pcs`;

/** For example "Sen, 28 Des 14.00". A bag is gone long before the next year. */
export function formatPickupTime(instant: string, timeZone: string): string {
  const date = new Date(instant);

  const day = date.toLocaleDateString("id-ID", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
  });

  return `${day} ${formatClock(date, timeZone)}`;
}

const formatClock = (date: Date, timeZone: string) =>
  date.toLocaleTimeString("id-ID", { timeZone, timeStyle: "short" });

/** For example "28 Des 2026 14.00", which is short enough for a receipt. */
export function formatNotaTime(
  instant: string | number,
  timeZone: string,
): string {
  const date = new Date(instant);

  const day = date.toLocaleDateString("id-ID", {
    timeZone,
    dateStyle: "medium",
  });

  return `${day} ${formatClock(date, timeZone)}`;
}
