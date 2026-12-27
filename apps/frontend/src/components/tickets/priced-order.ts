import type { DeliveryFee } from "@/lib/services/api/delivery/delivery.api";
import type {
  CurrentRates,
  ServiceRate,
} from "@/lib/services/api/shop/shop.api";
import type { Discount } from "@/lib/services/api/tickets/tickets.api";
import { t } from "@/lib/i18n";
import { parseQuantity, previewAmount } from "@/lib/utils/pricing";
import { previewDiscount } from "@/lib/utils/promo";
import { findFee, type DeliveryDraft } from "./delivery-draft";

/** Which ways an order went with the shop's courier. One fee pays for them. */
export type Travel = "delivery" | "pickup" | "both";

export type PricedLine = Omit<ServiceRate, "amountIdr"> & {
  /** Hundredths of a kilogram, or whole pieces. */
  quantity: number;
  /** What this quantity costs. */
  amountIdr: number;
};

export type PricedOrder = {
  /** Only services with a quantity that can be read. */
  lines: PricedLine[];
  discount: Discount | null;
  fee: DeliveryFee | null;
  totalIdr: number;
};

/** What makes the total something else than the services added up. */
export type Adjustment = {
  kind: "discount" | Travel;
  /** What the owner called it. */
  name: string;
  amountIdr: number;
};

export function describeAdjustment({ kind, name }: Adjustment): string {
  switch (kind) {
    case "discount":
      return name;
    case "delivery":
      return t("Delivery: {name}", { name });
    case "pickup":
      return t("Pickup: {name}", { name });
    case "both":
      return t("Pickup and delivery: {name}", { name });
  }
}

/** A fee without either is that of a paid order that isn't delivered any more. */
export function toTravel(isFetched: boolean, isDelivered: boolean): Travel {
  if (!isFetched) {
    return "delivery";
  }

  return isDelivered ? "both" : "pickup";
}

const sumUp = (amounts: { amountIdr: number }[]) =>
  amounts.reduce((sum, { amountIdr }) => sum + amountIdr, 0);

/** In the order in which they are added up. */
export function listAdjustments({
  discount,
  fee,
  pickup,
  delivery,
}: {
  discount: { amountIdr: number; promo: { name: string } } | null;
  fee: { name: string; amountIdr: number } | null;
  /** Null if the laundry was brought to the shop. */
  pickup: object | null;
  /** Null if the customer collects it. */
  delivery: object | null;
}): Adjustment[] {
  const adjustments: Adjustment[] = [];

  if (discount && discount.amountIdr > 0) {
    adjustments.push({
      kind: "discount",
      name: discount.promo.name,
      amountIdr: -discount.amountIdr,
    });
  }

  if (fee) {
    adjustments.push({
      kind: toTravel(pickup !== null, delivery !== null),
      name: fee.name,
      amountIdr: fee.amountIdr,
    });
  }

  return adjustments;
}

type OrderInput = {
  /** What staff typed for each service ID. */
  quantities: Record<string, string>;
  promoId: string;
  delivery: DeliveryDraft;
};

/** What a new order costs. The backend works out what it saves. */
export function priceOrder(
  { quantities, promoId, delivery }: OrderInput,
  { services, promos, ...travelFees }: Omit<CurrentRates, "version">,
): PricedOrder {
  const lines = services.flatMap((service) => {
    const quantity = parseQuantity(
      quantities[service.serviceId] ?? "",
      service.unit,
    );

    return quantity === null
      ? []
      : [
          {
            ...service,
            quantity,
            amountIdr: previewAmount(quantity, service),
          },
        ];
  });

  const promo = promos.find(({ id }) => id === promoId);

  const discount = promo
    ? { amountIdr: previewDiscount(promo, lines), promo }
    : null;

  const fee = findFee(delivery, travelFees);

  return {
    lines,
    discount,
    fee,
    totalIdr: sumUp(lines) - (discount?.amountIdr ?? 0) + (fee?.amountIdr ?? 0),
  };
}
