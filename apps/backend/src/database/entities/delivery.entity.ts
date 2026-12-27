import type {
  CustomerCheck as PrismaCustomerCheck,
  DeliveryFee as PrismaDeliveryFee,
  DeliverySettings as PrismaDeliverySettings,
  DeliveryTrip as PrismaDeliveryTrip,
} from '../../generated/prisma/client';

/** What an order pays to be fetched, brought or both. It never changes. */
export type DeliveryFee = Pick<PrismaDeliveryFee, 'id' | 'name' | 'amountIdr'>;

/** What a shop offers besides the counter, as an owner saved it last. */
export type DeliverySettings = Pick<
  PrismaDeliverySettings,
  'version' | 'offersDelivery' | 'offersPickup'
> & {
  fees: DeliveryFee[];
  savedAt: Date;
  staffName: string;
};

/** Where an order goes, and when. The phone number is the customer's. */
export type Delivery = {
  address: string;
  /** How to find it. */
  note: string | null;
  deliverAt: Date;
};

export type CustomerCheck = PrismaCustomerCheck;

/** What a change after intake can change about a delivery. */
export type DeliveryTerms = {
  /** Null if the customer collects the order at the shop. */
  delivery: Delivery | null;
  fee: DeliveryFee | null;
  totalIdr: number;
};

export type DeliveryChange = {
  actionId: string;
  revision: number;
  before: DeliveryTerms;
  after: DeliveryTerms;
  /** How staff knew that a new address is the customer's. */
  checkedBy: CustomerCheck | null;
  /** The number that staff added to an order without one. */
  addedPhone: string | null;
  staffName: string;
  changedAt: Date;
};

/** How a trip ended. */
export type TripOutcome = {
  actionId: string;
  result: NonNullable<PrismaDeliveryTrip['result']>;
  /** Null if it was brought back, or if only a check found out about it. */
  receivedBy: string | null;
  /** Why it was brought back, or else null. */
  returnReason: string | null;
  staffName: string;
  endedAt: Date;
};

/** One departure of an order. Known by the action that recorded it. */
export type DeliveryTrip = Pick<
  PrismaDeliveryTrip,
  'actionId' | 'courierName'
> & {
  staffName: string;
  departedAt: Date;
  /** Null while it is out. */
  outcome: TripOutcome | null;
};

/** Someone of the shop who can take an order along. */
export type Courier = { membershipId: string; name: string };
