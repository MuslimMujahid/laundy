import type { ShopSession } from "@/lib/services/api/shop/shop.api";

/**
 * Whether staff need the page with home pickups. The owner can turn them off
 * while some still wait. As with home delivery, only this app's own shops have
 * them.
 */
export const hasPickups = ({
  operatingMode,
  offersPickup,
  hasOpenPickups,
}: ShopSession["shop"]): boolean =>
  operatingMode === "web" && (offersPickup || hasOpenPickups);
