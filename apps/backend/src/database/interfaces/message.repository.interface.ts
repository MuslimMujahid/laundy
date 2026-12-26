import type { DueMessage, MessageFailure, ShopScope } from '../entities';

export interface IMessageRepository {
  /**
   * The message that waits longest, of a shop that sends messages. Moves its
   * next attempt first, so that nobody else gets it in the meantime.
   */
  claimDue(now: Date, nextAttemptAt: Date): Promise<DueMessage | null>;

  saveSent(id: string, sentAt: Date): Promise<void>;
  saveFailure(id: string, failure: MessageFailure): Promise<void>;
  saveNextAttempt(id: string, nextAttemptAt: Date): Promise<void>;

  /** Turns messages on for a shop, or off with null. */
  setWhatsappSince(scope: ShopScope, since: Date | null): Promise<void>;
}

export const MESSAGE_REPOSITORY = Symbol('IMessageRepository');
