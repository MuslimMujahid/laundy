import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type {
  LineChangeKind,
  LineProgress,
  Ticket,
} from '../../../database/entities';
import {
  TICKET_REPOSITORY,
  type ITicketRepository,
} from '../../../database/interfaces';
import { ApiException, ErrorCodes } from '../../../shared/errors';
import { AuthorizeShopService } from '../../shop-session/services';
import { notFound } from './not-found';
import { fingerprintOf, requireSameContent } from './repeated-action';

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

/**
 * The time of the next change to a ticket. Always later than the one before,
 * even if the server's clock was set back, so the history stays in order and
 * the ready time is that of the last finish.
 */
function nextChangeTime({ intakeAt, changes }: Ticket): Date {
  const previous = changes[0]?.changedAt ?? intakeAt;

  return new Date(Math.max(Date.now(), previous.getTime() + 1));
}

@Injectable()
export class ChangeLineProgressService {
  constructor(
    @Inject(TICKET_REPOSITORY)
    private readonly ticketRepository: ITicketRepository,
    private readonly authorizeShop: AuthorizeShopService,
  ) {}

  /**
   * Changes a line once per action ID. A repeat returns the ticket as it is now,
   * even if the line has moved on since, so it is checked before the revision.
   */
  change(
    session: UserSession,
    input: ChangeLineProgressInput,
  ): Promise<Ticket> {
    const { ticketId, lineId, actionId, change, expectedRevision } = input;
    const reason = change === 'reopen' ? (input.reason ?? null) : null;
    const kind = `line.${change}`;

    const fingerprint = fingerprintOf([
      kind,
      ticketId.toLowerCase(),
      lineId.toLowerCase(),
      expectedRevision,
      reason,
    ]);

    return this.ticketRepository.runProgressChange(async (transaction) => {
      const access = this.authorizeShop.requireAtShopAs(
        input.membershipId,
        await transaction.findAccess(session.session.id, session.user.id),
        ['processing'],
      );

      await transaction.lockShop(access);

      const existing = await transaction.findAction(access, actionId);

      if (existing) {
        return requireSameContent(existing, fingerprint);
      }

      const ticket = await transaction.findTicket(access, ticketId);
      const line = ticket?.lines.find(({ id }) => id === lineId.toLowerCase());

      if (!ticket || !line) {
        throw notFound('No ticket has this service');
      }

      const { from, to } = STEPS[change];

      if (line.revision !== expectedRevision || line.progress !== from) {
        throw new ApiException({
          code: ErrorCodes.LINE_CHANGED,
          message: 'This service has changed since it was shown',
          status: HttpStatus.CONFLICT,
        });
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
        action: {
          actionId,
          kind,
          fingerprint,
          membershipId: access.membershipId,
          sessionId: session.session.id,
        },
      });
    });
  }
}
