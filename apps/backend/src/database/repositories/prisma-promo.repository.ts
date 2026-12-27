import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infra/prisma';
import type { OwnedPromo, Promo, ShopScope } from '../entities';
import type {
  CreatePromoData,
  IPromoRepository,
  IPromoTransaction,
  PromoAuthor,
} from '../interfaces';
import { PrismaShopTransaction } from './prisma-shop-transaction';

/** The terms of a promo, as a ticket and staff need them. */
export const promoSelect = {
  id: true,
  name: true,
  percent: true,
  amountIdr: true,
  minimumIdr: true,
  firstDay: true,
  lastDay: true,
  services: {
    select: { service: { select: { id: true, label: true } } },
    orderBy: { service: { label: 'asc' } },
  },
} as const satisfies Prisma.PromoSelect;

type PromoRow = Prisma.PromoGetPayload<{ select: typeof promoSelect }>;

/** Prisma gives a day as its midnight in UTC. */
const toDay = (date: Date | null) =>
  date && date.toISOString().slice(0, '2026-12-26'.length);

const toDate = (day: string | null) => day && new Date(day);

export const toPromo = ({
  firstDay,
  lastDay,
  services,
  ...promo
}: PromoRow): Promo => ({
  ...promo,
  firstDay: toDay(firstDay),
  lastDay: toDay(lastDay),
  services: services.map(({ service: { id, label } }) => ({
    serviceId: id,
    label,
  })),
});

const OWNER_NAME = { select: { user: { select: { name: true } } } } as const;

const ownedSelect = {
  ...promoSelect,
  createdAt: true,
  createdBy: OWNER_NAME,
  endedAt: true,
  endedBy: OWNER_NAME,
} as const satisfies Prisma.PromoSelect;

const toOwnedPromo = ({
  createdAt,
  createdBy,
  endedAt,
  endedBy,
  ...promo
}: Prisma.PromoGetPayload<{ select: typeof ownedSelect }>): OwnedPromo => ({
  ...toPromo(promo),
  createdAt,
  createdBy: createdBy.user.name,
  endedAt,
  endedBy: endedBy?.user.name ?? null,
});

/** Neither ended nor past its last day. It may still have to begin. */
const isOpen = (day: string) =>
  ({
    endedAt: null,
    OR: [{ lastDay: null }, { lastDay: { gte: new Date(day) } }],
  }) satisfies Prisma.PromoWhereInput;

const BY_NAME = [
  { name: 'asc' },
  { id: 'asc' },
] satisfies Prisma.PromoOrderByWithRelationInput[];

/** What staff may give on this day. */
export async function findValidPromos(
  db: Prisma.TransactionClient,
  { providerId, shopId }: ShopScope,
  day: string,
): Promise<Promo[]> {
  const rows = await db.promo.findMany({
    where: {
      providerId,
      shopId,
      AND: [
        isOpen(day),
        { OR: [{ firstDay: null }, { firstDay: { lte: new Date(day) } }] },
      ],
    },
    orderBy: BY_NAME,
    select: promoSelect,
  });

  return rows.map(toPromo);
}

async function findOpenPromos(
  db: Prisma.TransactionClient,
  { providerId, shopId }: ShopScope,
  day: string,
): Promise<OwnedPromo[]> {
  const rows = await db.promo.findMany({
    where: { providerId, shopId, ...isOpen(day) },
    orderBy: BY_NAME,
    select: ownedSelect,
  });

  return rows.map(toOwnedPromo);
}

class PrismaPromoTransaction
  extends PrismaShopTransaction
  implements IPromoTransaction
{
  findOpen(scope: ShopScope, day: string) {
    return findOpenPromos(this.tx, scope, day);
  }

  async find(
    { providerId, shopId }: ShopScope,
    id: string,
  ): Promise<OwnedPromo | null> {
    const row = await this.tx.promo.findFirst({
      where: { providerId, shopId, id },
      select: ownedSelect,
    });

    return row && toOwnedPromo(row);
  }

  findAction({ providerId, shopId }: ShopScope, actionId: string) {
    return this.tx.promo.findFirst({
      where: { providerId, shopId, actionId },
      select: { id: true, fingerprint: true },
    });
  }

  async findOfferedServices(
    { providerId, shopId }: ShopScope,
    ids: string[],
  ): Promise<string[]> {
    const current = await this.tx.rateList.findFirst({
      where: { providerId, shopId },
      orderBy: { version: 'desc' },
      select: {
        rates: {
          where: { serviceId: { in: ids } },
          select: { serviceId: true },
        },
      },
    });

    return current?.rates.map(({ serviceId }) => serviceId) ?? [];
  }

  async create(
    { providerId, shopId }: ShopScope,
    { serviceIds, author, firstDay, lastDay, ...data }: CreatePromoData,
  ): Promise<OwnedPromo> {
    const { id } = await this.tx.promo.create({
      data: {
        ...data,
        providerId,
        shopId,
        firstDay: toDate(firstDay),
        lastDay: toDate(lastDay),
        createdById: author.membershipId,
        createdSessionId: author.sessionId,
      },
      select: { id: true },
    });

    await this.tx.promoService.createMany({
      data: serviceIds.map((serviceId) => ({
        promoId: id,
        serviceId,
        providerId,
        shopId,
      })),
    });

    return toOwnedPromo(
      await this.tx.promo.findUniqueOrThrow({
        where: { id },
        select: ownedSelect,
      }),
    );
  }

  async end(
    id: string,
    { membershipId, sessionId }: PromoAuthor,
  ): Promise<OwnedPromo> {
    const row = await this.tx.promo.update({
      where: { id, endedAt: null },
      data: {
        endedAt: new Date(),
        endedById: membershipId,
        endedSessionId: sessionId,
      },
      select: ownedSelect,
    });

    return toOwnedPromo(row);
  }
}

@Injectable()
export class PrismaPromoRepository implements IPromoRepository {
  constructor(private readonly prisma: PrismaService) {}

  findOpen(scope: ShopScope, day: string): Promise<OwnedPromo[]> {
    return findOpenPromos(this.prisma, scope, day);
  }

  findValid(scope: ShopScope, day: string): Promise<Promo[]> {
    return findValidPromos(this.prisma, scope, day);
  }

  async findOver(
    { providerId, shopId }: ShopScope,
    day: string,
    limit: number,
  ): Promise<OwnedPromo[]> {
    const rows = await this.prisma.promo.findMany({
      where: { providerId, shopId, NOT: isOpen(day) },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: limit,
      select: ownedSelect,
    });

    return rows.map(toOwnedPromo);
  }

  runChange<T>(work: (change: IPromoTransaction) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((tx) =>
      work(new PrismaPromoTransaction(tx)),
    );
  }
}
