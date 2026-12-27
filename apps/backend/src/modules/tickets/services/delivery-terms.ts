import type {
  Delivery,
  DeliveryFee,
  DeliverySettings,
  Ticket,
} from '../../../database/entities';
import { ApiException, ErrorCodes, conflict } from '../../../shared/errors';

/** What staff filled in. */
export type DeliveryInput = {
  address: string;
  note?: string;
  deliverAt: Date;
  feeId: string;
};

export const toDelivery = ({
  address,
  note = null,
  deliverAt,
}: Omit<DeliveryInput, 'note'> & { note?: string | null }): Delivery => ({
  address,
  note,
  deliverAt,
});

/** In the fingerprint of an action. */
export const deliveryContent = (delivery: DeliveryInput) => [
  delivery.address,
  delivery.note ?? null,
  delivery.deliverAt.toISOString(),
  delivery.feeId.toLowerCase(),
];

/** The owner may have changed the settings while staff filled in the page. */
const settingsChanged = (): ApiException =>
  conflict(
    ErrorCodes.DELIVERY_CHANGED,
    "The shop doesn't offer home delivery for this fee now",
  );

/**
 * What an order pays to be brought. One that is for delivery already can go on
 * with the fee it has, whatever the shop offers now.
 */
export function requireFee(
  settings: DeliverySettings | null,
  feeId: string,
  ticket: Pick<Ticket, 'delivery' | 'fee'> | null = null,
): DeliveryFee {
  const isOffered = settings?.offersDelivery ?? false;

  if (!isOffered && !ticket?.delivery) {
    throw settingsChanged();
  }

  const fees = [
    ...(ticket?.fee ? [ticket.fee] : []),
    ...(isOffered ? (settings?.fees ?? []) : []),
  ];

  const fee = fees.find(({ id }) => id === feeId.toLowerCase());

  if (!fee) {
    throw settingsChanged();
  }

  return fee;
}
