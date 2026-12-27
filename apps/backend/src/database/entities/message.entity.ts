import type {
  MessageFailure as PrismaMessageFailure,
  MessageKind as PrismaMessageKind,
  TicketMessage as PrismaTicketMessage,
} from '../../generated/prisma/client';
import type { Language, ShopScope } from './shop-access.entity';
import type { TicketSummary } from './ticket.entity';

export type MessageKind = PrismaMessageKind;
export type MessageFailure = PrismaMessageFailure;

/** A WhatsApp message to the customer, sent or not. */
export type TicketMessage = Pick<
  PrismaTicketMessage,
  'kind' | 'phone' | 'sendBefore' | 'sentAt' | 'failure'
>;

/** A message whose turn it is, with everything that its text needs. */
export type DueMessage = Pick<
  PrismaTicketMessage,
  'id' | 'kind' | 'phone' | 'attempts'
> &
  ShopScope & {
    shopName: string;
    /** Of the shop right now, not of when the message was queued. */
    language: Language;
    ticket: TicketSummary;
  };

/** How a shop's number is connected with WhatsApp. */
export type WhatsappLink =
  | { state: 'linked'; phone: string | null }
  /** Never connected, or disconnected on the phone. */
  | { state: 'unlinked' };

/** For the camera of the shop's phone. */
export type WhatsappQr = { png: Buffer; expiresInSeconds: number };

export type SendResult =
  | { outcome: 'sent' }
  | { outcome: 'failed'; failure: MessageFailure }
  /** Nobody knows whether it arrived, or it can't be sent right now. */
  | { outcome: 'try_again'; reason: string; afterSeconds: number };
