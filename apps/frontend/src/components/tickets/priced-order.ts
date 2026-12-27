import type {
  CurrentRates,
  ServiceRate,
} from "@/lib/services/api/shop/shop.api";
import type { Discount } from "@/lib/services/api/tickets/tickets.api";
import { parseQuantity, previewAmount } from "@/lib/utils/pricing";
import { previewDiscount } from "@/lib/utils/promo";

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
  totalIdr: number;
};

/** What makes the total something else than the services added up. */
export type Adjustment = { id: string; label: string; amountIdr: number };

const sumUp = (amounts: { amountIdr: number }[]) =>
  amounts.reduce((sum, { amountIdr }) => sum + amountIdr, 0);

/** In the order in which they are added up. */
export function listAdjustments({
  discount,
}: {
  discount: { amountIdr: number; promo: { name: string } } | null;
}): Adjustment[] {
  return discount && discount.amountIdr > 0
    ? [
        {
          id: "discount",
          label: discount.promo.name,
          amountIdr: -discount.amountIdr,
        },
      ]
    : [];
}

type OrderInput = {
  /** What staff typed for each service ID. */
  quantities: Record<string, string>;
  promoId: string;
};

/** What a new order costs. The backend works out what it saves. */
export function priceOrder(
  { quantities, promoId }: OrderInput,
  { services, promos }: CurrentRates,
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

  return {
    lines,
    discount,
    totalIdr: sumUp([...lines, ...listAdjustments({ discount })]),
  };
}
