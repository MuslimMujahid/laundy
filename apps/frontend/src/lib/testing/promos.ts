import type { Promo } from "@/lib/services/api/promos/promos.api";

export const promoOf = (changes: Partial<Promo> = {}): Promo => ({
  id: "january",
  name: "Promo Januari",
  percent: null,
  amountIdr: null,
  minimumIdr: null,
  services: [],
  firstDay: null,
  lastDay: null,
  ...changes,
});
