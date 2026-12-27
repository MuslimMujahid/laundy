import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { AuthService } from '@thallesp/nestjs-better-auth';
import type { Prisma } from '../../generated/prisma/client';
import { accountsIn, type Auth } from '../../infra/auth';
import { PrismaService } from '../../infra/prisma';
import { RESTORE_MARK } from '../../shared/recovery';
import { RecoveringShop } from '../entities';
import type {
  BeginRecoveryData,
  IRecoveryRepository,
  IRecoveryTransaction,
} from '../interfaces';

/** Reading every order of a large shop can take longer than Prisma allows. */
const TIME_LIMIT = { maxWait: 10_000, timeout: 120_000 } as const;

async function hasRestoreMark(db: Prisma.TransactionClient): Promise<boolean> {
  const [mark] = await db.$queryRawUnsafe<{ exists: boolean }[]>(
    RESTORE_MARK.exists,
  );

  return mark?.exists === true;
}

class PrismaRecoveryTransaction implements IRecoveryTransaction {
  constructor(
    private readonly tx: Prisma.TransactionClient,
    private readonly accounts: Awaited<ReturnType<typeof accountsIn>>,
  ) {}

  async lockShops(): Promise<void> {
    await this.tx.$queryRaw`SELECT "id" FROM "shop" ORDER BY "id" FOR UPDATE`;
  }

  async takeRestoreMark(): Promise<Date | null> {
    if (!(await hasRestoreMark(this.tx))) {
      return null;
    }

    const [mark] = await this.tx.$queryRawUnsafe<
      { recordsUntil: Date | null }[]
    >(RESTORE_MARK.read);

    await this.tx.$executeRawUnsafe(RESTORE_MARK.remove);

    return mark?.recordsUntil ?? null;
  }

  async begin({
    recordsUntil,
    startedAt,
    lowestNumber,
  }: BeginRecoveryData): Promise<RecoveringShop[]> {
    await this.accounts.endEveryWayIn();

    await this.tx.shopComputer.updateMany({
      where: { removedAt: null },
      data: { removedAt: startedAt },
    });

    await this.tx.shop.updateMany({
      where: { nextTicketNumber: { lt: lowestNumber } },
      data: { nextTicketNumber: lowestNumber },
    });

    await this.tx.shop.updateMany({
      where: { nextPickupNumber: { lt: lowestNumber } },
      data: { nextPickupNumber: lowestNumber },
    });

    const shops = await this.tx.shop.findMany({
      select: { id: true, providerId: true },
    });

    const recoveries = shops.map(({ id: shopId, providerId }) => ({
      id: randomUUID(),
      providerId,
      shopId,
      recordsUntil,
      startedAt,
    }));

    await this.tx.recovery.createMany({ data: recoveries });

    for (const { id: recoveryId, providerId, shopId } of recoveries) {
      await this.tx.ticket.updateMany({
        where: {
          providerId,
          shopId,
          collectedAt: null,
          cancelledAt: null,
          // One that still waits has been without records for longer.
          recoveryId: null,
        },
        data: { recoveryId },
      });
    }

    return this.findShops();
  }

  private async findShops(): Promise<RecoveringShop[]> {
    const shops = await this.tx.shop.findMany({
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        name: true,
        nextTicketNumber: true,
        memberships: {
          where: { active: true, roles: { some: { role: 'owner' } } },
          select: { user: { select: { email: true } } },
        },
        _count: {
          select: { tickets: { where: { recoveryId: { not: null } } } },
        },
      },
    });

    return shops.map(({ id, name, nextTicketNumber, memberships, _count }) => ({
      id,
      name,
      nextTicketNumber,
      owners: memberships.map(({ user }) => user.email).sort(),
      uncheckedTickets: _count.tickets,
    }));
  }
}

@Injectable()
export class PrismaRecoveryRepository implements IRecoveryRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService<Auth>,
  ) {}

  hasRestoreMark(): Promise<boolean> {
    return hasRestoreMark(this.prisma);
  }

  async canRecover(): Promise<boolean> {
    const [table] = await this.prisma.$queryRaw<{ exists: boolean }[]>`
      SELECT to_regclass('public.recovery') IS NOT NULL AS "exists"
    `;

    return table?.exists === true;
  }

  runRecovery<T>(
    work: (recovery: IRecoveryTransaction) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(
      async (tx) =>
        work(
          new PrismaRecoveryTransaction(
            tx,
            await accountsIn(this.authService.instance, tx),
          ),
        ),
      TIME_LIMIT,
    );
  }
}
