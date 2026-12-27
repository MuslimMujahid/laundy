import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type {
  DeliveryFee,
  PhotoRecord,
  Promo,
  ShopScope,
  StaffRole,
  Ticket,
} from '../../../database/entities';
import {
  TICKET_REPOSITORY,
  type IIntakeTransaction,
  type ITicketRepository,
} from '../../../database/interfaces';
import { fingerprintOf } from '../../../shared/actions';
import { dayAt } from '../../../shared/calendar';
import {
  ApiException,
  ErrorCodes,
  badRequest,
  conflict,
  notFound,
} from '../../../shared/errors';
import {
  newMessages,
  toQueued,
  toWhatsappNumber,
} from '../../../shared/messages';
import { requireOpenPickup } from '../../../shared/pickups';
import { KeepPhotosService } from '../../payments/services';
import { AuthorizeShopService } from '../../shop-session/services';
import { toMessageBasis } from '../ticket-messages';
import type { ChangeResult } from './change-ticket.service';
import {
  deliveryContent,
  requireFee,
  requirePickupFee,
  toDelivery,
  type DeliveryInput,
} from './delivery-terms';
import {
  readEvidence,
  type PaymentEvidence,
  type PaymentEvidenceInput,
} from './payment-evidence';
import { toPhoneDigits } from './phone-digits';
import { quoteTicket } from './quote-ticket';
import { requireSameContent } from './repeated-action';

type TicketRequest = {
  /** Who the page was opened by. */
  membershipId: string;
  actionId: string;
  rateListVersion: number;
  customerName: string;
  customerPhone?: string;
  /** Whether the customer agreed to WhatsApp messages about this order. */
  whatsappUpdates?: boolean;
  promisedAt: Date;
  lines: { serviceId: string; quantity: number }[];
  promoId?: string;
  /** Left out if the customer collects the order at the shop. */
  delivery?: DeliveryInput;
  /** Only for laundry that was fetched from the customer. */
  pickup?: {
    pickupId: string;
    /** Left out if a delivery has the fee for both. */
    feeId?: string;
  };
};

export type CreateTicketInput = TicketRequest & {
  /** Left out if the customer pays on collection. */
  payment?: PaymentEvidenceInput & {
    /** What staff confirmed they received. */
    amountIdr: number;
  };
};

/** The payment with its photo stored. */
type PaidNow = Omit<PaymentEvidence, 'jpeg'> & {
  amountIdr: number;
  photo: PhotoRecord | null;
};

const CREATE_TICKET = 'ticket.create';

const ROLES: StaffRole[] = ['counter'];

/** What is optional comes last, so that it changes nothing when it's absent. */
function fingerprint(input: TicketRequest, payment: PaidNow | null): string {
  return fingerprintOf([
    CREATE_TICKET,
    input.rateListVersion,
    input.customerName,
    input.customerPhone ?? null,
    input.promisedAt.toISOString(),
    input.lines.map(({ serviceId, quantity }) => [
      serviceId.toLowerCase(),
      quantity,
    ]),
    ...(input.whatsappUpdates ? ['whatsapp'] : []),
    ...(input.promoId ? ['promo', input.promoId.toLowerCase()] : []),
    ...(input.delivery ? ['delivery', ...deliveryContent(input.delivery)] : []),
    ...(input.pickup
      ? [
          'pickup',
          input.pickup.pickupId.toLowerCase(),
          input.pickup.feeId?.toLowerCase() ?? null,
        ]
      : []),
    ...(payment
      ? [
          'paid',
          payment.amountIdr,
          payment.method,
          payment.photo?.hash ?? null,
          payment.missingPhotoReason,
        ]
      : []),
  ]);
}

/** Refuses a promo that ended while staff filled in the order, or any other. */
function requireValidPromo(valid: Promo[], promoId: string): Promo {
  const promo = valid.find(({ id }) => id === promoId.toLowerCase());

  if (!promo) {
    throw conflict(
      ErrorCodes.PROMO_NOT_VALID,
      "This promo can't be given to an order that comes in now",
    );
  }

  return promo;
}

/** Whoever brings it has to be able to call, and needs it finished. */
function requirePossible(
  { deliverAt }: DeliveryInput,
  { customerPhone, promisedAt }: TicketRequest,
): void {
  if (!customerPhone) {
    throw badRequest('A delivery needs a phone number');
  }

  if (deliverAt < promisedAt) {
    throw badRequest('The laundry is only finished at the promised time');
  }
}

/** Refuses a request that a colleague made an order from, or cancelled. */
async function requireFetched(
  intake: IIntakeTransaction,
  scope: ShopScope,
  pickupId: string,
): Promise<void> {
  const pickup = await intake.findPickup(scope, pickupId.toLowerCase());

  if (!pickup) {
    throw notFound('This request does not exist');
  }

  requireOpenPickup(pickup);
}

/** There is one fee, however often the laundry travels. */
async function findFee(
  intake: IIntakeTransaction,
  scope: ShopScope,
  { delivery, pickup }: TicketRequest,
): Promise<DeliveryFee | null> {
  if (delivery && pickup?.feeId) {
    throw badRequest('The fee of the delivery is for the pickup too');
  }

  if (!delivery && !pickup) {
    return null;
  }

  const settings = await intake.findDeliverySettings(scope);

  return delivery
    ? requireFee(settings, delivery.feeId)
    : requirePickupFee(settings, pickup?.feeId);
}

@Injectable()
export class CreateTicketService {
  constructor(
    @Inject(TICKET_REPOSITORY)
    private readonly ticketRepository: ITicketRepository,
    private readonly authorizeShop: AuthorizeShopService,
    private readonly keepPhotos: KeepPhotosService,
  ) {}

  /**
   * Saves a ticket once per action ID. A repeat returns the ticket already
   * saved, so it is checked before anything that can change over time, such as
   * the current rates or the promised time. A payment at the counter is saved
   * with the ticket, so that neither is ever there without the other.
   */
  async create(
    session: UserSession,
    { payment, ...request }: CreateTicketInput,
  ): Promise<Ticket> {
    if (!payment) {
      return (await this.save(session, request, null)).ticket;
    }

    const { amountIdr, ...input } = payment;
    const { jpeg, ...evidence } = readEvidence(input);
    const paid = { amountIdr, ...evidence };

    if (!jpeg) {
      return (await this.save(session, request, { ...paid, photo: null }))
        .ticket;
    }

    // Nobody else may put anything into the storage. Whether this person may
    // take the order in is decided again when it is saved.
    const access = this.authorizeShop.requireAtShopAs(
      request.membershipId,
      await this.authorizeShop.member(session),
      ROLES,
    );

    const { ticket } = await this.keepPhotos.during(access, jpeg, (photo) =>
      this.save(session, request, { ...paid, photo }),
    );

    return ticket;
  }

  private save(
    session: UserSession,
    input: TicketRequest,
    payment: PaidNow | null,
  ): Promise<ChangeResult> {
    const contentFingerprint = fingerprint(input, payment);

    return this.ticketRepository.runIntake(async (intake) => {
      const access = await this.authorizeShop.lockShop(
        intake,
        session,
        (found) =>
          this.authorizeShop.requireAtShopAs(input.membershipId, found, ROLES),
      );

      const existing = await intake.findAction(access, input.actionId);

      if (existing) {
        return {
          ticket: requireSameContent(existing, contentFingerprint),
          isRepeat: true,
        };
      }

      if (payment) {
        this.authorizeShop.requireServerApproval(access);
      }

      const current = await intake.findCurrentRates(access);

      if (current?.version !== input.rateListVersion) {
        throw new ApiException({
          code: ErrorCodes.RATES_CHANGED,
          message: 'The rates have changed since this quote',
          status: HttpStatus.CONFLICT,
        });
      }

      const intakeAt = new Date();

      if (input.promisedAt <= intakeAt) {
        throw badRequest('The promised time must be later than now');
      }

      const customerPhone = input.customerPhone ?? null;
      const whatsappUpdates = input.whatsappUpdates ?? false;

      if (whatsappUpdates && !toWhatsappNumber(customerPhone)) {
        throw badRequest('WhatsApp messages need a mobile number');
      }

      const { delivery } = input;

      if (delivery) {
        requirePossible(delivery, input);
      }

      if (input.pickup) {
        await requireFetched(intake, access, input.pickup.pickupId);
      }

      const quote = quoteTicket(
        input.lines,
        current.rates,
        input.promoId
          ? requireValidPromo(
              await intake.findValidPromos(
                access,
                dayAt(intakeAt, access.timeZone),
              ),
              input.promoId,
            )
          : null,
        await findFee(intake, access, input),
      );

      if (payment && payment.amountIdr !== quote.totalIdr) {
        throw badRequest("The payment isn't the ticket's total");
      }

      let ticket = await intake.createTicket(access, {
        customerName: input.customerName,
        customerPhone,
        whatsappUpdates,
        customerPhoneDigits: toPhoneDigits(input.customerPhone ?? ''),
        intakeAt,
        promisedAt: input.promisedAt,
        timeZone: access.timeZone,
        ...quote,
        delivery: delivery ? toDelivery(delivery) : null,
        pickupId: input.pickup?.pickupId.toLowerCase() ?? null,
        payment,
        action: {
          actionId: input.actionId,
          kind: CREATE_TICKET,
          fingerprint: contentFingerprint,
          membershipId: access.membershipId,
          sessionId: session.session.id,
        },
      });

      for (const message of newMessages(null, toMessageBasis(ticket))) {
        ticket = await intake.queueMessage(
          access,
          ticket.id,
          toQueued(message, intakeAt),
        );
      }

      return { ticket, isRepeat: false };
    });
  }
}
