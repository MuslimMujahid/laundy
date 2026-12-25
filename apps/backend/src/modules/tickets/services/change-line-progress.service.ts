import { Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type {
  LineChangeKind,
  LineProgress,
  Ticket,
} from '../../../database/entities';
import { ErrorCodes } from '../../../shared/errors';
import { ChangeTicketService } from './change-ticket.service';
import { conflict } from './conflict';
import { nextChangeTime } from './next-change-time';
import { notFound } from './not-found';

export type ChangeLineProgressInput = {
  /** Who the page was opened by. */
  membershipId: string;
  ticketId: string;
  lineId: string;
  actionId: string;
  change: LineChangeKind;
  expectedRevision: number;
  /** Required to reopen a line. */
  reason?: string;
};

const STEPS: Record<LineChangeKind, { from: LineProgress; to: LineProgress }> =
  {
    start: { from: 'received', to: 'in_progress' },
    finish: { from: 'in_progress', to: 'ready' },
    reopen: { from: 'ready', to: 'in_progress' },
  };

@Injectable()
export class ChangeLineProgressService {
  constructor(private readonly changeTicket: ChangeTicketService) {}

  /** Moves a service on, or back if it is reopened. */
  async change(
    session: UserSession,
    input: ChangeLineProgressInput,
  ): Promise<Ticket> {
    const { membershipId, ticketId, actionId, change, expectedRevision } =
      input;

    const lineId = input.lineId.toLowerCase();
    const reason = change === 'reopen' ? (input.reason ?? null) : null;

    const { ticket: changed } = await this.changeTicket.change(
      session,
      {
        membershipId,
        ticketId,
        actionId,
        kind: `line.${change}`,
        content: [lineId, expectedRevision, reason],
        roles: ['processing'],
      },
      (ticket, { transaction, access, action }) => {
        const line = ticket.lines.find(({ id }) => id === lineId);

        if (!line) {
          throw notFound('No ticket has this service');
        }

        if (ticket.collection) {
          throw conflict(
            ErrorCodes.ALREADY_COLLECTED,
            'This ticket has already been collected',
          );
        }

        const { from, to } = STEPS[change];

        if (line.revision !== expectedRevision || line.progress !== from) {
          throw conflict(
            ErrorCodes.LINE_CHANGED,
            'This service has changed since it was shown',
          );
        }

        const changedAt = nextChangeTime(ticket);

        const isTicketReady =
          to === 'ready' &&
          ticket.lines.every(
            ({ id, progress }) => id === line.id || progress === 'ready',
          );

        return transaction.saveLineChange(access, {
          ticketId: ticket.id,
          line: {
            id: line.id,
            progress: to,
            revision: line.revision + 1,
            completedAt: to === 'ready' ? changedAt : null,
          },
          readyAt: isTicketReady ? changedAt : null,
          changedAt,
          kind: change,
          reason,
          action,
        });
      },
    );

    return changed;
  }
}
