import type {
  SendResult,
  ShopScope,
  WhatsappLink,
  WhatsappQr,
} from '../entities';

export type WhatsappMessage = {
  /** Digits with the country code. */
  phone: string;
  text: string;
  /** The same for every attempt, so that only one of them is sent. */
  key: string;
};

/**
 * The shops' numbers on WhatsApp. Apart from `send`, everything throws
 * `WhatsappUnavailable` if the service doesn't answer as it should.
 */
export interface IWhatsappRepository {
  /** Whether this server has a WhatsApp service at all. */
  readonly isSetUp: boolean;

  findLink(scope: ShopScope): Promise<WhatsappLink>;

  /** A code to scan, or null if the shop's number is connected already. */
  createQr(scope: ShopScope): Promise<WhatsappQr | null>;

  /** Disconnects the number and deletes its chats from the service. */
  unlink(scope: ShopScope): Promise<void>;

  /** Never throws because of WhatsApp: the result says what to do next. */
  send(scope: ShopScope, message: WhatsappMessage): Promise<SendResult>;
}

export const WHATSAPP_REPOSITORY = Symbol('IWhatsappRepository');

export class WhatsappUnavailable extends Error {}
