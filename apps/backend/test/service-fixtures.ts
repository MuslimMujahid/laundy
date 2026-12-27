import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { ShopAccess, StaffRole, Ticket } from '../src/database/entities';
import type {
  ITicketRepository,
  ITicketTransaction,
} from '../src/database/interfaces';
import { AuthorizeShopService } from '../src/modules/shop-session/services';
import { KeepPhotosService } from '../src/modules/payments/services';
import { ChangeTicketService } from '../src/modules/tickets/services';

/** For parts of a repository that a test must not reach. */
export const unused = () => Promise.reject(new Error('not used'));

/** Services that read access in a transaction never use its repository. */
export const authorizeShop = new AuthorizeShopService({
  find: unused,
  explainRefusal: unused,
  findRecoveries: () => Promise.resolve([]),
  setLanguage: unused,
  moveSessionEnd: unused,
});

/** For payments without a photo. */
export const noPhotos = new KeepPhotosService({
  save: unused,
  read: unused,
  remove: unused,
});

export const userSession = {
  session: { id: 'session' },
  user: { id: 'user' },
} as UserSession;

export function accessAs(role: StaffRole): ShopAccess {
  return {
    providerId: 'provider',
    shopId: 'shop',
    shopName: 'Shop',
    timeZone: 'Asia/Jakarta',
    operatingMode: 'web',
    language: 'id',
    whatsappSince: null,
    offersDelivery: false,
    offersPickup: false,
    hasOpenPickups: false,
    membershipId: 'membership',
    roles: [role],
    computer: { id: 'computer', name: 'Counter' },
    secondFactor: false,
  };
}

/** When the only service of `startedTicket` was started. */
export const LAST_CHANGE = new Date('2026-12-25T07:12:00.000Z');

export const startedTicket: Ticket = {
  id: 'ticket',
  reference: 'W-0001',
  customerName: 'Ibu Sari',
  customerPhone: null,
  whatsappUpdates: false,
  intakeAt: new Date('2026-12-25T07:00:00.000Z'),
  promisedAt: new Date('2026-12-28T07:00:00.000Z'),
  timeZone: 'Asia/Jakarta',
  totalIdr: 25_000,
  readyAt: null,
  outAt: null,
  revision: 1,
  lines: [
    {
      id: 'line',
      serviceId: 'bed-cover',
      label: 'Bed Cover',
      unit: 'piece',
      quantity: 1,
      unitPriceIdr: 25_000,
      amountIdr: 25_000,
      progress: 'in_progress',
      revision: 2,
      completedAt: null,
    },
  ],
  changes: [
    {
      actionId: 'earlier',
      lineId: 'line',
      kind: 'start',
      reason: null,
      staffName: 'Staff',
      changedAt: LAST_CHANGE,
    },
  ],
  discount: null,
  delivery: null,
  fee: null,
  pickup: null,
  deliveryChanges: [],
  trips: [],
  payment: null,
  collection: null,
  holds: [],
  corrections: [],
  cancellation: null,
  recovery: null,
  checks: [],
  messages: [],
};

export function fakeTicketRepository(
  parts: Partial<ITicketRepository>,
): ITicketRepository {
  return {
    findByReference: unused,
    findAction: unused,
    findList: unused,
    countLists: unused,
    findOverview: unused,
    search: unused,
    searchCustomers: unused,
    runIntake: unused,
    runTicketChange: unused,
    ...parts,
  };
}

/** Finds this ticket and no earlier action, and saves with these parts. */
export function changeTicketWith(
  access: ShopAccess,
  ticket: Ticket,
  parts: Partial<ITicketTransaction>,
): ChangeTicketService {
  const transaction: ITicketTransaction = {
    findAccess: () => Promise.resolve(access),
    lockShop: () => Promise.resolve(),
    findAction: () => Promise.resolve(null),
    findTicket: () => Promise.resolve(ticket),
    findDeliverySettings: unused,
    findStaffName: unused,
    queueMessage: unused,
    saveLineChange: unused,
    savePayment: unused,
    saveCollection: unused,
    saveHold: unused,
    saveHoldResolution: unused,
    saveCorrection: unused,
    saveCancellation: unused,
    saveCheck: unused,
    saveDeliveryChange: unused,
    saveDeparture: unused,
    saveTripOutcome: unused,
    ...parts,
  };

  return new ChangeTicketService(
    fakeTicketRepository({ runTicketChange: (work) => work(transaction) }),
    authorizeShop,
  );
}
