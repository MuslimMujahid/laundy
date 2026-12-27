import { formatRupiah } from "./pricing";
import { formatDate, formatShopClock } from "./shop-time";

/** For example "Rp54,000". Receipt printers may not have the app's own minus. */
export const formatNotaRupiah = (amountIdr: number): string =>
  formatRupiah(amountIdr).replace("−", "-");

/** For example "Mon 28 Dec 14:00". A bag is gone long before the next year. */
export function formatPickupTime(instant: string, timeZone: string): string {
  const day = formatDate(new Date(instant), {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
  });

  return `${day} ${formatShopClock(instant, timeZone)}`;
}

/** For example "28 Dec 2026 14:00", which is short enough for a receipt. */
export function formatNotaTime(
  instant: string | number,
  timeZone: string,
): string {
  const day = formatDate(new Date(instant), { timeZone, dateStyle: "medium" });

  return `${day} ${formatShopClock(instant, timeZone)}`;
}
