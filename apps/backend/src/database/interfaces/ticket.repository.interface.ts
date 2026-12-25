import {
  CurrentRates,
  ShopAccess,
  ShopScope,
  Ticket,
  TicketAction,
  TicketLine,
} from '../entities';

export type CreateTicketData = Pick<
  Ticket,
  | 'customerName'
  | 'customerPhone'
  | 'intakeAt'
  | 'promisedAt'
  | 'timeZone'
  | 'totalIdr'
> & {
  lines: (Omit<TicketLine, 'id'> & { rateId: string })[];
  action: Pick<TicketAction, 'actionId' | 'kind' | 'fingerprint'> & {
    membershipId: string;
    sessionId: string;
  };
};

/** Everything one intake reads and writes, inside a single transaction. */
export interface IIntakeTransaction {
  findAccess(sessionId: string, userId: string): Promise<ShopAccess | null>;

  /**
   * Makes other intakes at this shop wait until this one ends. A repeat sent at
   * the same time then finds the first one's action instead of racing it.
   */
  lockShop(scope: ShopScope): Promise<void>;

  findAction(scope: ShopScope, actionId: string): Promise<TicketAction | null>;
  findCurrentRates(scope: ShopScope): Promise<CurrentRates | null>;

  /** Takes the shop's next reference and saves the ticket, lines and action. */
  createTicket(scope: ShopScope, data: CreateTicketData): Promise<Ticket>;
}

export interface ITicketRepository {
  findByReference(scope: ShopScope, reference: string): Promise<Ticket | null>;
  findAction(scope: ShopScope, actionId: string): Promise<TicketAction | null>;

  /** Commits when `work` resolves. Saves nothing when it rejects. */
  runIntake<T>(work: (intake: IIntakeTransaction) => Promise<T>): Promise<T>;
}

export const TICKET_REPOSITORY = Symbol('ITicketRepository');
