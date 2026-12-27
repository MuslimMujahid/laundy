import type {
  Delivery,
  DeliveryFee,
  DeliverySettings,
  Ticket,
} from '../../../database/entities';
import {
  ApiException,
  ErrorCodes,
  badRequest,
  conflict,
} from '../../../shared/errors';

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
const settingsChanged = (service: 'delivery' | 'pickup'): ApiException =>
  conflict(
    ErrorCodes.DELIVERY_CHANGED,
    `The shop doesn't offer home ${service} for this fee now`,
  );

const findFee = (fees: DeliveryFee[], feeId: string) =>
  fees.find(({ id }) => id === feeId.toLowerCase());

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
    throw settingsChanged('delivery');
  }

  const fee = findFee(
    [
      ...(ticket?.fee ? [ticket.fee] : []),
      ...(isOffered ? (settings?.fees ?? []) : []),
    ],
    feeId,
  );

  if (!fee) {
    throw settingsChanged('delivery');
  }

  return fee;
}

/**
 * What an order pays that was fetched, and that the customer collects. The shop
 * may have stopped fetching since then, which its list of fees survives. Null
 * only if that list is empty.
 */
export function requirePickupFee(
  settings: DeliverySettings | null,
  feeId: string | undefined,
): DeliveryFee | null {
  const fees = settings?.fees ?? [];

  if (!feeId) {
    if (fees.length > 0) {
      throw badRequest('Laundry that was fetched needs a fee');
    }

    return null;
  }

  const fee = findFee(fees, feeId);

  if (!fee) {
    throw settingsChanged('pickup');
  }

  return fee;
}

/** One that was fetched keeps its fee, or gets another one from the list. */
export function changePickupFee(
  settings: DeliverySettings | null,
  feeId: string | undefined,
  { fee }: Pick<Ticket, 'fee'>,
): DeliveryFee | null {
  return !feeId || fee?.id === feeId.toLowerCase()
    ? fee
    : requirePickupFee(settings, feeId);
}
