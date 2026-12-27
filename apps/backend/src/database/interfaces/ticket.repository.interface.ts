import type { QueuedMessage } from '../../shared/messages';
import type { PaginationInput } from '../../shared/pagination';
import {
  Cancellation,
  Collection,
  Correction,
  CurrentRates,
  Customer,
  CustomerCheck,
  Delivery,
  DeliverySettings,
  DeliveryTerms,
  Hold,
  HoldResolution,
  LineChange,
  Payment,
  PaymentMethod,
  PhotoRecord,
  Pickup,
  Promo,
  ShopScope,
  Ticket,
  TicketAction,
  TicketCheck,
  TicketLine,
  TicketSummary,
  TripOutcome,
} from '../entities';
import type { IShopTransaction } from './shop-transaction.interface';

/** Every line starts as received, so its progress isn't given. */
export type NewTicketLine = Omit<
  TicketLine,
  'id' | 'progress' | 'revision' | 'completedAt'
> & { rateId: string };

export type CreateTicketData = Pick<
  Ticket,
  | 'customerName'
  | 'customerPhone'
  | 'whatsappUpdates'
  | 'intakeAt'
  | 'promisedAt'
  | 'timeZone'
  | 'totalIdr'
> & {
  /** The phone number as search needs it. */
  customerPhoneDigits: string | null;
  lines: NewTicketLine[];
  /** Null for the full price. */
  promoId: string | null;
  /** Already off the total. */
  discountIdr: number;
  /** Null if the customer collects it at the shop. */
  delivery: Delivery | null;
  /** Already in the total. */
  deliveryFeeId: string | null;
  /** The open request that it was fetched for. This ends it. */
  pickupId: string | null;
  /** Null if the customer pays later. It counts from the intake. */
  payment: NewPayment | null;
  action: ActionData;
};

/** Who made a change, and its fingerprint. */
export type ActionData = Pick<
  TicketAction,
  'actionId' | 'kind' | 'fingerprint'
> & {
  membershipId: string;
  sessionId: string;
};

export type SaveLineChangeData = Pick<LineChange, 'kind' | 'reason'> & {
  ticketId: string;
  /** The line as it is after the change. */
  line: Pick<TicketLine, 'id' | 'progress' | 'revision' | 'completedAt'>;
  /** The ticket's ready time after the change. */
  readyAt: Date | null;
  changedAt: Date;
  action: ActionData;
};

export type NewPayment = Pick<Payment, 'amountIdr' | 'missingPhotoReason'> & {
  method: PaymentMethod;
  /** Already stored. */
  photo: PhotoRecord | null;
};

export type SavePaymentData = NewPayment &
  Pick<Payment, 'recordedAt'> & { ticketId: string; action: ActionData };

export type SaveCollectionData = Pick<Collection, 'collectedAt'> & {
  ticketId: string;
  action: ActionData;
};

export type SaveHoldData = Pick<Hold, 'kind' | 'reason' | 'openedAt'> & {
  ticketId: string;
  action: ActionData;
};

export type SaveHoldResolutionData = Pick<
  HoldResolution,
  'note' | 'proof' | 'resolvedAt'
> & {
  ticketId: string;
  /** The action that opened the hold. */
  holdId: string;
  action: ActionData;
};

export type SaveCorrectionData = Pick<
  Correction,
  'revision' | 'reason' | 'before' | 'after' | 'lines' | 'correctedAt'
> & {
  ticketId: string;
  /** The corrected phone number as search needs it. */
  customerPhoneDigits: string | null;
  action: ActionData;
};

export type SaveCancellationData = Pick<
  Cancellation,
  'reason' | 'refundMethod' | 'cancelledAt'
> & {
  ticketId: string;
  action: ActionData;
};

export type SaveDeliveryChangeData = {
  ticketId: string;
  /** The ticket's revision after this change. */
  revision: number;
  before: DeliveryTerms;
  after: DeliveryTerms;
  checkedBy: CustomerCheck | null;
  /** Only for a ticket without a phone number. */
  addedPhone: string | null;
  /** That number as search needs it. */
  addedPhoneDigits: string | null;
  changedAt: Date;
  action: ActionData;
};

export type SaveDepartureData = {
  ticketId: string;
  courierName: string;
  /** Null for someone who doesn't work at the shop. */
  courierId: string | null;
  departedAt: Date;
  action: ActionData;
};

export type SaveTripOutcomeData = Pick<
  TripOutcome,
  'result' | 'receivedBy' | 'returnReason' | 'endedAt'
> & {
  ticketId: string;
  /** The action that recorded the departure. */
  tripId: string;
  action: ActionData;
};

export type SaveCheckData = Pick<TicketCheck, 'result' | 'checkedAt'> & {
  /** The ticket's total if the check records its payment, or else null. */
  paidIdr: number | null;
  ticketId: string;
  action: ActionData;
};

/** What every change to a ticket needs, inside a single transaction. */
interface IActionTransaction extends IShopTransaction {
  findAction(scope: ShopScope, actionId: string): Promise<TicketAction | null>;

  /** Null for a shop that never saved any, and so doesn't deliver. */
  findDeliverySettings(scope: ShopScope): Promise<DeliverySettings | null>;

  /**
   * Has this sent to the customer, if the shop sends messages and this number
   * didn't get it before. Returns the ticket with it.
   */
  queueMessage(
    scope: ShopScope,
    ticketId: string,
    message: QueuedMessage,
  ): Promise<Ticket>;
}

export interface IIntakeTransaction extends IActionTransaction {
  findCurrentRates(scope: ShopScope): Promise<CurrentRates | null>;

  /** The promos that staff may give on this day of the shop's calendar. */
  findValidPromos(scope: ShopScope, day: string): Promise<Promo[]>;

  findPickup(scope: ShopScope, pickupId: string): Promise<Pickup | null>;

  /**
   * Takes the shop's next reference and saves the ticket, its lines, the
   * payment if there is one, the end of the request that it was fetched for,
   * and the one action for all of it.
   */
  createTicket(scope: ShopScope, data: CreateTicketData): Promise<Ticket>;
}

/** For changing a ticket that already exists. */
export interface ITicketTransaction extends IActionTransaction {
  findTicket(scope: ShopScope, ticketId: string): Promise<Ticket | null>;

  /** Saves the line, the ticket's ready time, the action and the history. */
  saveLineChange(scope: ShopScope, data: SaveLineChangeData): Promise<Ticket>;

  /** Saves the payment and its action. */
  savePayment(scope: ShopScope, data: SavePaymentData): Promise<Ticket>;

  /** Saves the collection and its action. Fails without a payment. */
  saveCollection(scope: ShopScope, data: SaveCollectionData): Promise<Ticket>;

  /** Saves an open hold and its action. */
  saveHold(scope: ShopScope, data: SaveHoldData): Promise<Ticket>;

  /** Settles an open hold and saves the action. */
  saveHoldResolution(
    scope: ShopScope,
    data: SaveHoldResolutionData,
  ): Promise<Ticket>;

  /** Saves the new values, the ones from before and the action. */
  saveCorrection(scope: ShopScope, data: SaveCorrectionData): Promise<Ticket>;

  /** Saves the cancellation and its action. */
  saveCancellation(
    scope: ShopScope,
    data: SaveCancellationData,
  ): Promise<Ticket>;

  /** The name of someone who works at the shop now. */
  findStaffName(scope: ShopScope, membershipId: string): Promise<string | null>;

  /** Saves where the ticket goes now, what it was before and the action. */
  saveDeliveryChange(
    scope: ShopScope,
    data: SaveDeliveryChangeData,
  ): Promise<Ticket>;

  /** Saves the start of a trip and its action. */
  saveDeparture(scope: ShopScope, data: SaveDepartureData): Promise<Ticket>;

  /**
   * Ends a trip and saves the action. If the ticket was delivered, also saves
   * its collection under the same action. Fails without a payment.
   */
  saveTripOutcome(scope: ShopScope, data: SaveTripOutcomeData): Promise<Ticket>;

  /**
   * Saves the result and its action, so that the ticket can change again. Also
   * saves the payment, and for a ticket that was handed over its finished
   * services, the end of its trip and the collection, all under the same
   * action.
   */
  saveCheck(scope: ShopScope, data: SaveCheckData): Promise<Ticket>;
}

/**
 * - `unfinished`: not ready yet, by earliest promise.
 * - `overdue`: the unfinished ones promised before `now`, in the same order.
 * - `awaiting-collection`: ready for the customer to collect, by earliest ready
 *   time.
 * - `deliveries`: ready to be brought to the customer or on the way, by the
 *   earliest planned time.
 * - `unchecked`: those that an owner has to check after a recovery, by earliest
 *   intake.
 *
 * Collected and cancelled tickets are in none of them.
 */
export type TicketList =
  'unfinished' | 'overdue' | 'awaiting-collection' | 'deliveries' | 'unchecked';

export type TicketListQuery = PaginationInput & {
  list: TicketList;
  now: Date;
};

/** Finds tickets that match any of these. */
export type TicketSearchQuery = PaginationInput & {
  /** The whole reference. */
  reference: string;
  /** Any part of the name, ignoring letter case. */
  name: string;
  /** Any part of the phone number's digits, or how they start. */
  phone: { part: string; start: string | null } | null;
};

/** Finds customers by either, in the same way. */
export type CustomerSearchQuery = Pick<TicketSearchQuery, 'name' | 'phone'> &
  Pick<PaginationInput, 'limit'>;

/** One page of tickets, with how many there are on all pages. */
export type TicketPage = { tickets: TicketSummary[]; total: number };

/** How many tickets are in each list. */
export type TicketCounts = Record<TicketList, number>;

export type TicketOverviewQuery = Pick<PaginationInput, 'limit'> & {
  now: Date;
};

/**
 * Every ticket that is neither collected nor cancelled, at one moment: promised
 * before `now`, promised for later, ready to collect, or ready to deliver.
 */
export type TicketOverview = Record<
  'overdue' | 'notDue' | 'awaitingCollection' | 'deliveries',
  TicketPage
>;

export interface ITicketRepository {
  findByReference(scope: ShopScope, reference: string): Promise<Ticket | null>;
  findAction(scope: ShopScope, actionId: string): Promise<TicketAction | null>;

  findList(scope: ShopScope, query: TicketListQuery): Promise<TicketPage>;

  /** All counts come from one moment, so they agree with each other. */
  countLists(scope: ShopScope, now: Date): Promise<TicketCounts>;

  findOverview(
    scope: ShopScope,
    query: TicketOverviewQuery,
  ): Promise<TicketOverview>;

  /** Newest intake first. */
  search(scope: ShopScope, query: TicketSearchQuery): Promise<TicketPage>;

  /**
   * Customers with a phone number, by their last order. The same name and
   * number count as one customer, however they are written.
   */
  searchCustomers(
    scope: ShopScope,
    query: CustomerSearchQuery,
  ): Promise<Customer[]>;

  /** Commits when `work` resolves. Saves nothing when it rejects. */
  runIntake<T>(work: (intake: IIntakeTransaction) => Promise<T>): Promise<T>;

  /** Commits when `work` resolves. Saves nothing when it rejects. */
  runTicketChange<T>(
    work: (change: ITicketTransaction) => Promise<T>,
  ): Promise<T>;
}

export const TICKET_REPOSITORY = Symbol('ITicketRepository');
