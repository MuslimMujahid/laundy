import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infra/prisma';
import type { PaginationInput } from '../../shared/pagination';
import { Correction, Hold, ShopScope, Ticket, TicketAction } from '../entities';
import type {
  CreateTicketData,
  IIntakeTransaction,
  ITicketRepository,
  ITicketTransaction,
  SaveCancellationData,
  SaveCheckData,
  SaveCollectionData,
  SaveCorrectionData,
  SaveHoldData,
  SaveHoldResolutionData,
  SaveLineChangeData,
  SavePaymentData,
  TicketCounts,
  TicketListQuery,
  TicketOverview,
  TicketOverviewQuery,
  TicketPage,
  TicketSearchQuery,
} from '../interfaces';
import { findCurrentRates } from './prisma-rate.repository';
import { PrismaShopTransaction } from './prisma-shop-transaction';

/** Who took an action, and when. */
const actionSelect = {
  createdAt: true,
  membership: { select: { user: { select: { name: true } } } },
} as const satisfies Prisma.ActionSelect;

const recoverySelect = {
  recordsUntil: true,
  startedAt: true,
} as const satisfies Prisma.RecoverySelect;

const ticketSelect = {
  id: true,
  reference: true,
  customerName: true,
  customerPhone: true,
  intakeAt: true,
  promisedAt: true,
  timeZone: true,
  totalIdr: true,
  readyAt: true,
  revision: true,
  lines: {
    select: {
      id: true,
      serviceId: true,
      label: true,
      unit: true,
      quantity: true,
      unitPriceIdr: true,
      amountIdr: true,
      progress: true,
      revision: true,
      completedAt: true,
    },
    orderBy: { position: 'asc' },
  },
  lineChanges: {
    select: {
      actionId: true,
      lineId: true,
      kind: true,
      reason: true,
      action: { select: actionSelect },
    },
    orderBy: [{ action: { createdAt: 'desc' } }, { revision: 'desc' }],
  },
  payment: {
    select: {
      actionId: true,
      amountIdr: true,
      method: true,
      photoKey: true,
      missingPhotoReason: true,
      action: { select: actionSelect },
    },
  },
  collection: {
    select: { actionId: true, action: { select: actionSelect } },
  },
  holds: {
    select: {
      actionId: true,
      kind: true,
      reason: true,
      note: true,
      proof: true,
      action: { select: actionSelect },
      resolvedAction: { select: { actionId: true, ...actionSelect } },
    },
    orderBy: { action: { createdAt: 'desc' } },
  },
  corrections: {
    select: {
      actionId: true,
      revision: true,
      reason: true,
      customerNameBefore: true,
      customerNameAfter: true,
      customerPhoneBefore: true,
      customerPhoneAfter: true,
      promisedAtBefore: true,
      promisedAtAfter: true,
      totalIdrBefore: true,
      totalIdrAfter: true,
      lines: {
        select: {
          lineId: true,
          quantityBefore: true,
          quantityAfter: true,
          amountIdrBefore: true,
          amountIdrAfter: true,
        },
        orderBy: { line: { position: 'asc' } },
      },
      action: { select: actionSelect },
    },
    orderBy: { revision: 'desc' },
  },
  cancellation: {
    select: { actionId: true, reason: true, action: { select: actionSelect } },
  },
  recovery: { select: recoverySelect },
  checks: {
    select: {
      actionId: true,
      result: true,
      recovery: { select: recoverySelect },
      action: { select: actionSelect },
    },
    orderBy: { action: { createdAt: 'desc' } },
  },
} as const satisfies Prisma.TicketSelect;

const summarySelect = {
  id: true,
  reference: true,
  customerName: true,
  customerPhone: true,
  intakeAt: true,
  promisedAt: true,
  timeZone: true,
  totalIdr: true,
  readyAt: true,
  collectedAt: true,
  cancelledAt: true,
  openHoldCount: true,
  recoveryId: true,
  lines: {
    select: { label: true, progress: true },
    orderBy: { position: 'asc' },
  },
  payment: { select: { actionId: true } },
} as const satisfies Prisma.TicketSelect;

type TicketRow = Prisma.TicketGetPayload<{ select: typeof ticketSelect }>;

function toHold({
  note,
  proof,
  action,
  resolvedAction,
  ...hold
}: TicketRow['holds'][number]): Hold {
  return {
    ...hold,
    staffName: action.membership.user.name,
    openedAt: action.createdAt,
    // The database refuses one without the other. If it ever happened, the
    // hold would stay open, which is the safe side.
    resolution:
      resolvedAction && note !== null
        ? {
            actionId: resolvedAction.actionId,
            note,
            proof,
            staffName: resolvedAction.membership.user.name,
            resolvedAt: resolvedAction.createdAt,
          }
        : null,
  };
}

function toCorrection({
  actionId,
  revision,
  reason,
  lines,
  action,
  ...values
}: TicketRow['corrections'][number]): Correction {
  return {
    actionId,
    revision,
    reason,
    before: {
      customerName: values.customerNameBefore,
      customerPhone: values.customerPhoneBefore,
      promisedAt: values.promisedAtBefore,
      totalIdr: values.totalIdrBefore,
    },
    after: {
      customerName: values.customerNameAfter,
      customerPhone: values.customerPhoneAfter,
      promisedAt: values.promisedAtAfter,
      totalIdr: values.totalIdrAfter,
    },
    lines: lines.map((line) => ({
      lineId: line.lineId,
      before: {
        quantity: line.quantityBefore,
        amountIdr: line.amountIdrBefore,
      },
      after: { quantity: line.quantityAfter, amountIdr: line.amountIdrAfter },
    })),
    staffName: action.membership.user.name,
    correctedAt: action.createdAt,
  };
}

function toTicket({
  lineChanges,
  payment,
  collection,
  holds,
  corrections,
  cancellation,
  checks,
  ...ticket
}: TicketRow): Ticket {
  return {
    ...ticket,
    changes: lineChanges.map(({ action, ...change }) => ({
      ...change,
      staffName: action.membership.user.name,
      changedAt: action.createdAt,
    })),
    payment: payment && {
      actionId: payment.actionId,
      amountIdr: payment.amountIdr,
      method: payment.method,
      hasPhoto: payment.photoKey !== null,
      missingPhotoReason: payment.missingPhotoReason,
      staffName: payment.action.membership.user.name,
      recordedAt: payment.action.createdAt,
    },
    collection: collection && {
      actionId: collection.actionId,
      staffName: collection.action.membership.user.name,
      collectedAt: collection.action.createdAt,
    },
    holds: holds.map(toHold),
    corrections: corrections.map(toCorrection),
    cancellation: cancellation && {
      actionId: cancellation.actionId,
      reason: cancellation.reason,
      staffName: cancellation.action.membership.user.name,
      cancelledAt: cancellation.action.createdAt,
    },
    checks: checks.map(({ actionId, result, recovery, action }) => ({
      actionId,
      result,
      ...recovery,
      staffName: action.membership.user.name,
      checkedAt: action.createdAt,
    })),
  };
}

/** Prisma passes these to LIKE as wildcards, but in a name they are only text. */
function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&');
}

/** W is reserved for the server; enrolled phones will get their own prefixes. */
function formatReference(ticketNumber: number): string {
  return `W-${String(ticketNumber).padStart(4, '0')}`;
}

async function findAction(
  db: Prisma.TransactionClient,
  { providerId, shopId }: ShopScope,
  actionId: string,
): Promise<TicketAction | null> {
  const action = await db.action.findFirst({
    where: { providerId, shopId, actionId },
    select: {
      actionId: true,
      kind: true,
      fingerprint: true,
      ticket: { select: ticketSelect },
    },
  });

  return action && { ...action, ticket: toTicket(action.ticket) };
}

class PrismaTicketTransaction
  extends PrismaShopTransaction
  implements IIntakeTransaction, ITicketTransaction
{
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

    return this.loadTicket(ticketId);
  }

  async findTicket(
    { providerId, shopId }: ShopScope,
    ticketId: string,
  ): Promise<Ticket | null> {
    const ticket = await this.tx.ticket.findFirst({
      where: { id: ticketId, providerId, shopId },
      select: ticketSelect,
    });

    return ticket && toTicket(ticket);
  }

  async saveLineChange(
    { providerId, shopId }: ShopScope,
    data: SaveLineChangeData,
  ): Promise<Ticket> {
    const { ticketId, line, readyAt, changedAt, kind, reason, action } = data;
    const scope = { providerId, shopId, ticketId };

    await this.tx.ticketLine.update({
      where: { id: line.id, ...scope },
      data: {
        progress: line.progress,
        revision: line.revision,
        completedAt: line.completedAt,
      },
    });

    await this.tx.ticket.update({
      where: { id: ticketId, providerId, shopId },
      data: { readyAt },
    });

    await this.tx.action.create({
      data: { ...action, ...scope, createdAt: changedAt },
    });

    await this.tx.lineChange.create({
      data: {
        ...scope,
        actionId: action.actionId,
        lineId: line.id,
        kind,
        revision: line.revision,
        reason,
      },
    });

    return this.loadTicket(ticketId);
  }

  async savePayment(
    { providerId, shopId }: ShopScope,
    { ticketId, photo, recordedAt, action, ...payment }: SavePaymentData,
  ): Promise<Ticket> {
    const scope = { providerId, shopId, ticketId };

    await this.tx.action.create({
      data: { ...action, ...scope, createdAt: recordedAt },
    });

    await this.tx.payment.create({
      data: {
        ...scope,
        ...payment,
        actionId: action.actionId,
        photoKey: photo?.key,
        photoHash: photo?.hash,
      },
    });

    return this.loadTicket(ticketId);
  }

  async saveCollection(
    { providerId, shopId }: ShopScope,
    { ticketId, collectedAt, action }: SaveCollectionData,
  ): Promise<Ticket> {
    const scope = { providerId, shopId, ticketId };

    await this.tx.action.create({
      data: { ...action, ...scope, createdAt: collectedAt },
    });

    await this.tx.collection.create({
      data: { ...scope, actionId: action.actionId },
    });

    await this.tx.ticket.update({
      where: { id: ticketId, providerId, shopId },
      data: { collectedAt },
    });

    return this.loadTicket(ticketId);
  }

  async saveHold(
    { providerId, shopId }: ShopScope,
    { ticketId, kind, reason, openedAt, action }: SaveHoldData,
  ): Promise<Ticket> {
    const scope = { providerId, shopId, ticketId };

    await this.tx.action.create({
      data: { ...action, ...scope, createdAt: openedAt },
    });

    await this.tx.hold.create({
      data: { ...scope, actionId: action.actionId, kind, reason },
    });

    await this.tx.ticket.update({
      where: { id: ticketId, providerId, shopId },
      data: { openHoldCount: { increment: 1 } },
    });

    return this.loadTicket(ticketId);
  }

  async saveHoldResolution(
    { providerId, shopId }: ShopScope,
    data: SaveHoldResolutionData,
  ): Promise<Ticket> {
    const { ticketId, holdId, note, proof, resolvedAt, action } = data;
    const scope = { providerId, shopId, ticketId };

    await this.tx.action.create({
      data: { ...action, ...scope, createdAt: resolvedAt },
    });

    await this.tx.hold.update({
      where: {
        shopId_actionId: { shopId, actionId: holdId },
        providerId,
        ticketId,
        resolvedActionId: null,
      },
      data: { resolvedActionId: action.actionId, note, proof },
    });

    await this.tx.ticket.update({
      where: { id: ticketId, providerId, shopId },
      data: { openHoldCount: { decrement: 1 } },
    });

    return this.loadTicket(ticketId);
  }

  async saveCorrection(
    { providerId, shopId }: ShopScope,
    { ticketId, before, after, lines, action, ...data }: SaveCorrectionData,
  ): Promise<Ticket> {
    const scope = { providerId, shopId, ticketId };
    const { actionId } = action;

    await this.tx.action.create({
      data: { ...action, ...scope, createdAt: data.correctedAt },
    });

    await this.tx.correction.create({
      data: {
        ...scope,
        actionId,
        revision: data.revision,
        reason: data.reason,
        customerNameBefore: before.customerName,
        customerNameAfter: after.customerName,
        customerPhoneBefore: before.customerPhone,
        customerPhoneAfter: after.customerPhone,
        promisedAtBefore: before.promisedAt,
        promisedAtAfter: after.promisedAt,
        totalIdrBefore: before.totalIdr,
        totalIdrAfter: after.totalIdr,
      },
    });

    await this.tx.lineCorrection.createMany({
      data: lines.map((line) => ({
        ...scope,
        actionId,
        lineId: line.lineId,
        quantityBefore: line.before.quantity,
        quantityAfter: line.after.quantity,
        amountIdrBefore: line.before.amountIdr,
        amountIdrAfter: line.after.amountIdr,
      })),
    });

    for (const line of lines) {
      await this.tx.ticketLine.update({
        where: { id: line.lineId, ...scope },
        data: line.after,
      });
    }

    await this.tx.ticket.update({
      where: {
        id: ticketId,
        providerId,
        shopId,
        revision: data.revision - 1,
      },
      data: {
        ...after,
        customerPhoneDigits: data.customerPhoneDigits,
        revision: data.revision,
      },
    });

    return this.loadTicket(ticketId);
  }

  async saveCancellation(
    { providerId, shopId }: ShopScope,
    { ticketId, reason, cancelledAt, action }: SaveCancellationData,
  ): Promise<Ticket> {
    const scope = { providerId, shopId, ticketId };

    await this.tx.action.create({
      data: { ...action, ...scope, createdAt: cancelledAt },
    });

    await this.tx.cancellation.create({
      data: { ...scope, actionId: action.actionId, reason },
    });

    await this.tx.ticket.update({
      where: { id: ticketId, providerId, shopId },
      data: { cancelledAt },
    });

    return this.loadTicket(ticketId);
  }

  async saveCheck(
    { providerId, shopId }: ShopScope,
    { ticketId, result, paidIdr, checkedAt, action }: SaveCheckData,
  ): Promise<Ticket> {
    const scope = { providerId, shopId, ticketId };
    const { actionId } = action;

    const { recoveryId, readyAt } = await this.tx.ticket.findFirstOrThrow({
      where: { id: ticketId, providerId, shopId },
      select: { recoveryId: true, readyAt: true },
    });

    if (!recoveryId) {
      throw new Error('This ticket has nothing to check');
    }

    await this.tx.action.create({
      data: { ...action, ...scope, createdAt: checkedAt },
    });

    await this.tx.ticketCheck.create({
      data: { ...scope, actionId, recoveryId, result },
    });

    if (paidIdr !== null) {
      await this.tx.payment.create({
        data: { ...scope, actionId, amountIdr: paidIdr },
      });
    }

    const isHandedOver = result === 'handed_over';

    if (isHandedOver) {
      await this.tx.ticketLine.updateMany({
        where: { ...scope, progress: { not: 'ready' } },
        data: {
          progress: 'ready',
          revision: { increment: 1 },
          completedAt: checkedAt,
        },
      });

      await this.tx.collection.create({ data: { ...scope, actionId } });
    }

    await this.tx.ticket.update({
      where: { id: ticketId, providerId, shopId },
      data: {
        recoveryId: null,
        ...(isHandedOver
          ? { readyAt: readyAt ?? checkedAt, collectedAt: checkedAt }
          : {}),
      },
    });

    return this.loadTicket(ticketId);
  }

  private async loadTicket(id: string): Promise<Ticket> {
    return toTicket(
      await this.tx.ticket.findUniqueOrThrow({
        where: { id },
        select: ticketSelect,
      }),
    );
  }
}

/**
 * Prisma loads a ticket with several queries. Without one snapshot for all of
 * them, a change saved in between gives a ticket that contradicts itself.
 */
const ONE_SNAPSHOT = { isolationLevel: 'RepeatableRead' } as const;

type TicketFilter = Required<
  Pick<Prisma.TicketFindManyArgs, 'orderBy' | 'where'>
>;

/**
 * Every ticket that is neither collected nor cancelled is in one of the first
 * two. After a recovery, it can also be in the last one.
 */
function activeLists(scope: ShopScope) {
  const active = { ...scope, collectedAt: null, cancelledAt: null };

  return {
    unfinished: {
      where: { ...active, readyAt: null },
      orderBy: [{ promisedAt: 'asc' }, { id: 'asc' }],
    },
    awaitingCollection: {
      where: { ...active, readyAt: { not: null } },
      orderBy: [{ readyAt: 'asc' }, { id: 'asc' }],
    },
    unchecked: {
      where: { ...active, recoveryId: { not: null } },
      orderBy: [{ intakeAt: 'asc' }, { id: 'asc' }],
    },
  } satisfies Record<string, TicketFilter>;
}

const promised = (
  { where, orderBy }: TicketFilter,
  promisedAt: Prisma.DateTimeFilter,
): TicketFilter => ({ where: { ...where, promisedAt }, orderBy });

async function findPage(
  tx: Prisma.TransactionClient,
  { where, orderBy }: TicketFilter,
  { limit, offset }: PaginationInput,
): Promise<TicketPage> {
  const total = await tx.ticket.count({ where });

  const tickets = await tx.ticket.findMany({
    where,
    select: summarySelect,
    orderBy,
    take: limit,
    skip: offset,
  });

  return { tickets, total };
}

@Injectable()
export class PrismaTicketRepository implements ITicketRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByReference(
    { providerId, shopId }: ShopScope,
    reference: string,
  ): Promise<Ticket | null> {
    const ticket = await this.prisma.$transaction(
      (tx) =>
        tx.ticket.findFirst({
          where: { providerId, shopId, reference },
          select: ticketSelect,
        }),
      ONE_SNAPSHOT,
    );

    return ticket && toTicket(ticket);
  }

  findAction(scope: ShopScope, actionId: string): Promise<TicketAction | null> {
    return this.prisma.$transaction(
      (tx) => findAction(tx, scope, actionId),
      ONE_SNAPSHOT,
    );
  }

  findList(
    { providerId, shopId }: ShopScope,
    { list, now, ...page }: TicketListQuery,
  ): Promise<TicketPage> {
    const { awaitingCollection, unfinished, unchecked } = activeLists({
      providerId,
      shopId,
    });

    switch (list) {
      case 'awaiting-collection':
        return this.findPage(awaitingCollection, page);
      case 'overdue':
        return this.findPage(promised(unfinished, { lt: now }), page);
      case 'unfinished':
        return this.findPage(unfinished, page);
      case 'unchecked':
        return this.findPage(unchecked, page);
    }
  }

  countLists(
    { providerId, shopId }: ShopScope,
    now: Date,
  ): Promise<TicketCounts> {
    const { awaitingCollection, unfinished, unchecked } = activeLists({
      providerId,
      shopId,
    });

    return this.prisma.$transaction(async ({ ticket }) => {
      const count = ({ where }: TicketFilter) => ticket.count({ where });

      return {
        unfinished: await count(unfinished),
        overdue: await count(promised(unfinished, { lt: now })),
        'awaiting-collection': await count(awaitingCollection),
        unchecked: await count(unchecked),
      };
    }, ONE_SNAPSHOT);
  }

  findOverview(
    { providerId, shopId }: ShopScope,
    { now, limit }: TicketOverviewQuery,
  ): Promise<TicketOverview> {
    const page = { limit, offset: 0 };

    const { awaitingCollection, unfinished } = activeLists({
      providerId,
      shopId,
    });

    return this.prisma.$transaction(
      async (tx) => ({
        overdue: await findPage(tx, promised(unfinished, { lt: now }), page),
        notDue: await findPage(tx, promised(unfinished, { gte: now }), page),
        awaitingCollection: await findPage(tx, awaitingCollection, page),
      }),
      ONE_SNAPSHOT,
    );
  }

  search(
    { providerId, shopId }: ShopScope,
    { reference, name, phone, ...page }: TicketSearchQuery,
  ): Promise<TicketPage> {
    return this.findPage(
      {
        where: {
          providerId,
          shopId,
          OR: [
            { reference },
            {
              customerName: { contains: escapeLike(name), mode: 'insensitive' },
            },
            ...(phone
              ? [{ customerPhoneDigits: { contains: phone.part } }]
              : []),
            ...(phone?.start
              ? [{ customerPhoneDigits: { startsWith: phone.start } }]
              : []),
          ],
        },
        orderBy: [{ intakeAt: 'desc' }, { id: 'asc' }],
      },
      page,
    );
  }

  /** The tickets and their total come from one snapshot, so they agree. */
  private findPage(list: TicketFilter, page: PaginationInput) {
    return this.prisma.$transaction(
      (tx) => findPage(tx, list, page),
      ONE_SNAPSHOT,
    );
  }

  runIntake<T>(work: (intake: IIntakeTransaction) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((tx) =>
      work(new PrismaTicketTransaction(tx)),
    );
  }

  runTicketChange<T>(
    work: (change: ITicketTransaction) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction((tx) =>
      work(new PrismaTicketTransaction(tx)),
    );
  }
}
