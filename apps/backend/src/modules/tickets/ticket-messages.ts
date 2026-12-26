import type {
  MessageFailure,
  MessageKind,
  Ticket,
  TicketMessage,
  TicketSummary,
} from '../../database/entities';
import {
  fittingMessage,
  isSameMessage,
  toSummaryBasis,
  type MessageBasis,
} from '../../shared/messages';

export function toMessageBasis(ticket: Ticket): MessageBasis {
  return {
    whatsappUpdates: ticket.whatsappUpdates,
    customerPhone: ticket.customerPhone,
    isReady: ticket.readyAt !== null,
    isOnHold: ticket.holds.some(({ resolution }) => !resolution),
    isClosed: Boolean(
      ticket.collection ?? ticket.cancellation ?? ticket.recovery,
    ),
  };
}

export type DescribedMessage = {
  kind: MessageKind;
  phone: string;
} & (
  | { state: 'sent'; sentAt: Date }
  | { state: 'waiting' }
  | { state: 'failed'; reason: MessageFailure | 'too_late' }
);

/** Leaves out what wasn't sent and won't be, because it isn't true any more. */
export function describeMessages(ticket: Ticket, now: Date) {
  const fitting = fittingMessage(toMessageBasis(ticket));

  return ticket.messages.flatMap((message): DescribedMessage[] => {
    const { kind, phone, sentAt } = message;

    if (sentAt) {
      return [{ kind, phone, state: 'sent', sentAt }];
    }

    if (!isSameMessage(fitting, message)) {
      return [];
    }

    const reason = whyNotSent(message, now);

    return [
      reason
        ? { kind, phone, state: 'failed', reason }
        : { kind, phone, state: 'waiting' },
    ];
  });
}

/** Whether staff have to say that it is ready, because no message did. */
export function isWaitingForCall(ticket: TicketSummary, now: Date): boolean {
  const fitting = fittingMessage(toSummaryBasis(ticket));

  return (
    fitting?.kind === 'ready' &&
    ticket.messages.some(
      (message) =>
        isSameMessage(fitting, message) &&
        !message.sentAt &&
        whyNotSent(message, now) !== null,
    )
  );
}

function whyNotSent(
  { failure, sendBefore }: TicketMessage,
  now: Date,
): MessageFailure | 'too_late' | null {
  return failure ?? (sendBefore <= now ? 'too_late' : null);
}
