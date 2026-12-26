import { Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type {
  PhotoRecord,
  StaffRole,
  Ticket,
} from '../../../database/entities';
import { ErrorCodes, badRequest, conflict } from '../../../shared/errors';
import { KeepPhotosService } from '../../payments/services';
import { AuthorizeShopService } from '../../shop-session/services';
import {
  ChangeTicketService,
  type ChangeResult,
} from './change-ticket.service';
import { nextChangeTime } from './next-change-time';
import {
  readEvidence,
  type PaymentEvidence,
  type PaymentEvidenceInput,
} from './payment-evidence';
import { requireNotCancelled } from './require-active';

type PaymentRequest = {
  /** Who the page was opened by. */
  membershipId: string;
  ticketId: string;
  actionId: string;
  /** What staff confirmed they received. */
  amountIdr: number;
};

export type RecordPaymentInput = PaymentRequest & PaymentEvidenceInput;

const ROLES: StaffRole[] = ['counter'];

@Injectable()
export class RecordPaymentService {
  constructor(
    private readonly changeTicket: ChangeTicketService,
    private readonly authorizeShop: AuthorizeShopService,
    private readonly keepPhotos: KeepPhotosService,
  ) {}

  /** Records the one full payment of a ticket. */
  async record(
    session: UserSession,
    { method, photo, missingPhotoReason, ...request }: RecordPaymentInput,
  ): Promise<Ticket> {
    const evidence = readEvidence({ method, photo, missingPhotoReason });
    const { jpeg } = evidence;

    if (!jpeg) {
      return (await this.save(session, request, evidence, null)).ticket;
    }

    // Nobody else may put anything into the storage. Whether this person may
    // record the payment is decided again when it is saved.
    const access = this.authorizeShop.requireAtShopAs(
      request.membershipId,
      await this.authorizeShop.member(session),
      ROLES,
    );

    const { ticket } = await this.keepPhotos.during(access, jpeg, (stored) =>
      this.save(session, request, evidence, stored),
    );

    return ticket;
  }

  private save(
    session: UserSession,
    { amountIdr, ...request }: PaymentRequest,
    { method, missingPhotoReason }: PaymentEvidence,
    photo: PhotoRecord | null,
  ): Promise<ChangeResult> {
    return this.changeTicket.change(
      session,
      {
        ...request,
        kind: 'ticket.pay',
        content: [amountIdr, method, photo?.hash ?? null, missingPhotoReason],
        roles: ROLES,
      },
      (ticket, { transaction, access, action }) => {
        this.authorizeShop.requireServerApproval(access);

        requireNotCancelled(ticket);

        if (ticket.payment) {
          throw conflict(
            ErrorCodes.ALREADY_PAID,
            'This ticket has already been paid',
          );
        }

        if (amountIdr !== ticket.totalIdr) {
          throw badRequest(
            "This isn't the ticket's total. It may have been corrected",
          );
        }

        return transaction.savePayment(access, {
          ticketId: ticket.id,
          amountIdr,
          method,
          photo,
          missingPhotoReason,
          recordedAt: nextChangeTime(ticket),
          action,
        });
      },
    );
  }
}
