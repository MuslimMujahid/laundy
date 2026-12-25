import type {
  Action as PrismaAction,
  Ticket as PrismaTicket,
  TicketLine as PrismaTicketLine,
} from '../../generated/prisma/client';

export type TicketLine = Pick<
  PrismaTicketLine,
  | 'id'
  | 'serviceId'
  | 'label'
  | 'unit'
  | 'quantity'
  | 'unitPriceIdr'
  | 'amountIdr'
>;

export type Ticket = Pick<
  PrismaTicket,
  | 'id'
  | 'reference'
  | 'customerName'
  | 'customerPhone'
  | 'intakeAt'
  | 'promisedAt'
  | 'timeZone'
  | 'totalIdr'
> & { lines: TicketLine[] };

export type TicketAction = Pick<
  PrismaAction,
  'actionId' | 'kind' | 'fingerprint'
> & { ticket: Ticket };
