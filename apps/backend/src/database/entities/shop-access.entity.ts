import type {
  Language as PrismaLanguage,
  Membership,
  Shop,
  ShopComputer,
  StaffRole as PrismaStaffRole,
} from '../../generated/prisma/client';

export type StaffRole = PrismaStaffRole;

/** What someone can read Laundy in. */
export type Language = PrismaLanguage;

/** Limits a query to one shop. Always taken from the session, never the request. */
export type ShopScope = {
  providerId: Shop['providerId'];
  shopId: Shop['id'];
};

/** What is chosen when a shop is set up. */
export type ShopSettings = Pick<Shop, 'name' | 'timeZone' | 'operatingMode'>;

/** What a signed-in session may do, and at which shop. */
export type ShopAccess = ShopScope & {
  shopName: Shop['name'];
  timeZone: Shop['timeZone'];
  operatingMode: Shop['operatingMode'];
  /** Of the app, the papers and the messages, for everyone in the shop. */
  language: Language;
  /** Null while customers get no WhatsApp messages. */
  whatsappSince: Shop['whatsappSince'];
  /** Whether new orders can be brought to the customer. */
  offersDelivery: boolean;
  /** Whether customers can ask to have their laundry fetched. */
  offersPickup: boolean;
  /** Also after the shop stopped offering it. */
  hasOpenPickups: boolean;
  membershipId: Membership['id'];
  roles: StaffRole[];
  /** The registered computer of a session at the shop. An owner elsewhere has none. */
  computer: Pick<ShopComputer, 'id' | 'name'> | null;
  /** Whether the session began with a code from an authenticator app. */
  secondFactor: boolean;
};

/** Why a session has no access to a shop. */
export type AccessRefusal =
  'not_a_member' | 'computer_not_registered' | 'second_factor_required';
