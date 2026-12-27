export const ErrorCodes = {
  UNKNOWN: 'UNKNOWN',
  TOO_MANY_REQUEST: 'TOO_MANY_REQUEST',
  INTERNAL_SERVER_ERROR: 'INTERNAL_SERVER_ERROR',
  BAD_REQUEST: 'BAD_REQUEST',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  /** An action ID was reused with different content. */
  ACTION_CONTENT_MISMATCH: 'ACTION_CONTENT_MISMATCH',
  /** The quote used a rate list that is no longer current. */
  RATES_CHANGED: 'RATES_CHANGED',
  /** The promo can't be given to an order that comes in now. */
  PROMO_NOT_VALID: 'PROMO_NOT_VALID',
  /**
   * The shop doesn't offer home delivery or pickup any more, or not for this
   * fee. Or the change was based on older settings.
   */
  DELIVERY_CHANGED: 'DELIVERY_CHANGED',
  /** A home pickup request changed, became an order or was cancelled. */
  PICKUP_CHANGED: 'PICKUP_CHANGED',
  /** The laundry isn't at the shop until staff record how the trip ended. */
  OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
  /** The customer chose to have it delivered. */
  FOR_DELIVERY: 'FOR_DELIVERY',
  /** The customer chose to collect it. */
  NOT_FOR_DELIVERY: 'NOT_FOR_DELIVERY',
  /** Someone recorded before how this trip ended. */
  TRIP_ENDED: 'TRIP_ENDED',
  /** The change was based on older texts about the shop. */
  DETAILS_CHANGED: 'DETAILS_CHANGED',
  /** The line is no longer in the state that the change was based on. */
  LINE_CHANGED: 'LINE_CHANGED',
  /** The ticket already has its one payment. */
  ALREADY_PAID: 'ALREADY_PAID',
  /** The customer has already picked the ticket up. */
  ALREADY_COLLECTED: 'ALREADY_COLLECTED',
  /** The ticket has been cancelled. */
  CANCELLED: 'CANCELLED',
  /** The ticket was corrected after the page showed it. */
  TICKET_CHANGED: 'TICKET_CHANGED',
  /**
   * Something about the ticket must be settled before it can be collected, or
   * cancelled by anyone but the owner.
   */
  ON_HOLD: 'ON_HOLD',
  /** The ticket already has an open hold of this kind. */
  ALREADY_HELD: 'ALREADY_HELD',
  /** The hold was settled before. */
  HOLD_RESOLVED: 'HOLD_RESOLVED',
  /** A service on the ticket isn't finished. */
  NOT_READY: 'NOT_READY',
  /** The ticket has no payment yet. */
  NOT_PAID: 'NOT_PAID',
  /** Photos can't be stored or read right now. Nothing was saved. */
  PHOTO_STORAGE_UNAVAILABLE: 'PHOTO_STORAGE_UNAVAILABLE',
  /** The server can't reach its WhatsApp service, or that can't reach WhatsApp. */
  WHATSAPP_UNAVAILABLE: 'WHATSAPP_UNAVAILABLE',
  /** The shop's number isn't connected with WhatsApp. */
  WHATSAPP_NOT_LINKED: 'WHATSAPP_NOT_LINKED',
  /** An owner first has to say what became of the ticket since the backup. */
  NOT_CHECKED: 'NOT_CHECKED',
  /** The ticket doesn't wait for a check, or not any more. */
  ALREADY_CHECKED: 'ALREADY_CHECKED',
  /** Someone already signs in with this email address. */
  EMAIL_TAKEN: 'EMAIL_TAKEN',
  /** The person's access isn't what the page showed any more. */
  STAFF_CHANGED: 'STAFF_CHANGED',
  /** Owners can't change their own access, so a shop always keeps one. */
  OWN_ACCESS: 'OWN_ACCESS',
  /** The person doesn't work at a shop, or not any more. */
  NOT_A_MEMBER: 'NOT_A_MEMBER',
  /** They signed in outside the shop, or on a computer that was removed. */
  COMPUTER_NOT_REGISTERED: 'COMPUTER_NOT_REGISTERED',
  /** An owner signed in with only a password, where that isn't enough. */
  SECOND_FACTOR_REQUIRED: 'SECOND_FACTOR_REQUIRED',
  /** The code from the authenticator app isn't right. */
  WRONG_CODE: 'WRONG_CODE',
  /** The page belongs to someone who is no longer signed in. */
  SESSION_CHANGED: 'SESSION_CHANGED',
} as const;

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];
