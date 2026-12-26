import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
} from '@nestjs/common';
import type { DueMessage, SendResult } from '../../../database/entities';
import {
  MESSAGE_REPOSITORY,
  WHATSAPP_REPOSITORY,
  type IMessageRepository,
  type IWhatsappRepository,
} from '../../../database/interfaces';
import {
  fittingMessage,
  isSameMessage,
  toSummaryBasis,
} from '../../../shared/messages';
import { messageText } from './message-text';

const SECOND = 1000;

/** Also the pause between two messages: WhatsApp distrusts a burst. */
const LOOK_EVERY_MS = 5 * SECOND;

/** Longer than an attempt can take, so that no two overlap. */
const ATTEMPT_MS = 60 * SECOND;

const FIRST_RETRY_SECONDS = 30;
const LAST_RETRY_SECONDS = 5 * 60;

const inSeconds = (seconds: number) => new Date(Date.now() + seconds * SECOND);

@Injectable()
export class SendMessagesService implements OnApplicationShutdown {
  private readonly logger = new Logger(SendMessagesService.name);
  private timer: NodeJS.Timeout | null = null;
  private isStopped = false;

  constructor(
    @Inject(MESSAGE_REPOSITORY)
    private readonly messageRepository: IMessageRepository,
    @Inject(WHATSAPP_REPOSITORY)
    private readonly whatsappRepository: IWhatsappRepository,
  ) {}

  /** Keeps sending what is due, one at a time, until the server stops. */
  start(): void {
    if (!this.whatsappRepository.isSetUp || this.isStopped) {
      return;
    }

    this.timer = setTimeout(() => {
      this.sendNext()
        .catch((error: unknown) => {
          // Such as a database that is restarting. The next look comes anyway.
          this.logger.error('Could not look for messages to send', error);
        })
        .finally(() => this.start());
    }, LOOK_EVERY_MS);
  }

  onApplicationShutdown(): void {
    this.isStopped = true;

    if (this.timer) {
      clearTimeout(this.timer);
    }
  }

  /** Returns whether there was a message to send. */
  async sendNext(): Promise<boolean> {
    let message: DueMessage | null;

    do {
      message = await this.messageRepository.claimDue(
        new Date(),
        new Date(Date.now() + ATTEMPT_MS),
      );
    } while (message && !isStillTrue(message));

    if (!message) {
      return false;
    }

    const result = await this.whatsappRepository.send(message, {
      phone: message.phone,
      text: messageText(message),
      // From the ticket, so that it is the same in records from a backup.
      key: [message.ticket.id, message.kind, message.phone].join(':'),
    });

    await this.save(message, result);

    return true;
  }

  private async save(
    { id, attempts, ticket, kind }: DueMessage,
    result: SendResult,
  ): Promise<void> {
    switch (result.outcome) {
      case 'sent':
        return this.messageRepository.saveSent(id, new Date());

      case 'failed':
        this.logger.warn(
          `The "${kind}" message for ticket ${ticket.id} can't be sent: ${result.failure}`,
        );

        return this.messageRepository.saveFailure(id, result.failure);

      case 'try_again': {
        const seconds = Math.max(
          result.afterSeconds,
          Math.min(
            FIRST_RETRY_SECONDS * 2 ** (attempts - 1),
            LAST_RETRY_SECONDS,
          ),
        );

        this.logger.warn(
          `The "${kind}" message for ticket ${ticket.id} wasn't sent (${result.reason}). Next attempt in ${seconds} seconds`,
        );

        return this.messageRepository.saveNextAttempt(id, inSeconds(seconds));
      }
    }
  }
}

/** The ticket may have been reopened, corrected or collected since then. */
const isStillTrue = (message: DueMessage) =>
  isSameMessage(fittingMessage(toSummaryBasis(message.ticket)), message);
