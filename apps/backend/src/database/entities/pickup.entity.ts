import type {
  Pickup as PrismaPickup,
  PickupChange as PrismaPickupChange,
} from '../../generated/prisma/client';

/** What staff agreed with the customer. */
export type PickupTerms = Pick<
  PrismaPickup,
  'customerName' | 'customerPhone' | 'address' | 'note' | 'pickupAt'
>;

/** One action on a request. What made it an order is an action of the order. */
export type PickupChange = Pick<
  PrismaPickupChange,
  'actionId' | 'kind' | 'reason'
> & {
  /** The terms after it. Null if it gave none. */
  terms: PickupTerms | null;
  staffName: string;
  changedAt: Date;
};

/** Laundry to fetch from a customer, before anyone could weigh it. */
export type Pickup = PickupTerms &
  Pick<PrismaPickup, 'id' | 'state' | 'revision' | 'endedAt'> & {
    /** What is written on the bag, such as J-0001. */
    reference: string;
    /** Newest first. */
    changes: PickupChange[];
    /** The order that it became. */
    ticketReference: string | null;
  };
