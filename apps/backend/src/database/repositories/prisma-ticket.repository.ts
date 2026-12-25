import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infra/prisma';
import { ShopScope, Ticket, TicketAction } from '../entities';
import type {
  CreateTicketData,
  IIntakeTransaction,
  ITicketRepository,
} from '../interfaces';
import { findCurrentRates } from './prisma-rate.repository';
import { findShopAccess } from './prisma-shop-access.repository';

const ticketSelect = {
  id: true,
  reference: true,
  customerName: true,
  customerPhone: true,
  intakeAt: true,
  promisedAt: true,
  timeZone: true,
  totalIdr: true,
  lines: {
    select: {
      id: true,
      serviceId: true,
      label: true,
      unit: true,
      quantity: true,
      unitPriceIdr: true,
      amountIdr: true,
    },
    orderBy: { position: 'asc' },
  },
} as const satisfies Prisma.TicketSelect;

/** W is reserved for the server; enrolled phones will get their own prefixes. */
function formatReference(ticketNumber: number): string {
  return `W-${String(ticketNumber).padStart(4, '0')}`;
}

function findAction(
  db: Prisma.TransactionClient,
  { providerId, shopId }: ShopScope,
  actionId: string,
): Promise<TicketAction | null> {
  return db.action.findFirst({
    where: { providerId, shopId, actionId },
    select: {
      actionId: true,
      kind: true,
      fingerprint: true,
      ticket: { select: ticketSelect },
    },
  });
}

class PrismaIntakeTransaction implements IIntakeTransaction {
  constructor(private readonly tx: Prisma.TransactionClient) {}

  findAccess(sessionId: string, userId: string) {
    return findShopAccess(this.tx, sessionId, userId);
  }

  async lockShop({ shopId }: ShopScope): Promise<void> {
    await this.tx.$queryRaw`
      SELECT "id" FROM "shop" WHERE "id" = ${shopId}::uuid FOR UPDATE
    `;
  }

  findAction(scope: ShopScope, actionId: string) {
    return findAction(this.tx, scope, actionId);
  }

  findCurrentRates(scope: ShopScope) {
    return findCurrentRates(this.tx, scope);
  }

  async createTicket(
    { providerId, shopId }: ShopScope,
    { lines, action, ...ticket }: CreateTicketData,
  ): Promise<Ticket> {
    const shop = await this.tx.shop.update({
      where: { id: shopId },
      data: { nextTicketNumber: { increment: 1 } },
      select: { nextTicketNumber: true },
    });

    const { id: ticketId } = await this.tx.ticket.create({
      data: {
        ...ticket,
        providerId,
        shopId,
        reference: formatReference(shop.nextTicketNumber - 1),
        actionId: action.actionId,
      },
      select: { id: true },
    });

    await this.tx.ticketLine.createMany({
      data: lines.map((line, position) => ({
        ...line,
        providerId,
        shopId,
        ticketId,
        position,
      })),
    });

    await this.tx.action.create({
      data: {
        ...action,
        providerId,
        shopId,
        ticketId,
        createdAt: ticket.intakeAt,
      },
    });

    return this.tx.ticket.findUniqueOrThrow({
      where: { id: ticketId },
      select: ticketSelect,
    });
  }
}

@Injectable()
export class PrismaTicketRepository implements ITicketRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByReference(
    { providerId, shopId }: ShopScope,
    reference: string,
  ): Promise<Ticket | null> {
    return this.prisma.ticket.findFirst({
      where: { providerId, shopId, reference },
      select: ticketSelect,
    });
  }

  findAction(scope: ShopScope, actionId: string): Promise<TicketAction | null> {
    return findAction(this.prisma, scope, actionId);
  }

  runIntake<T>(work: (intake: IIntakeTransaction) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((tx) =>
      work(new PrismaIntakeTransaction(tx)),
    );
  }
}
