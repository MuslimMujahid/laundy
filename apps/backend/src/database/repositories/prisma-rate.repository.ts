import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infra/prisma';
import { CurrentRates, ShopScope } from '../entities';
import type {
  CreateRateListData,
  IRateRepository,
  IRateTransaction,
} from '../interfaces';
import { PrismaShopTransaction } from './prisma-shop-transaction';

/** The list with the highest version is the current one. */
export async function findCurrentRates(
  db: Prisma.TransactionClient,
  { providerId, shopId }: ShopScope,
): Promise<CurrentRates | null> {
  const list = await db.rateList.findFirst({
    where: { providerId, shopId },
    orderBy: { version: 'desc' },
    select: {
      version: true,
      createdAt: true,
      membership: { select: { user: { select: { name: true } } } },
      rates: {
        select: {
          id: true,
          amountIdr: true,
          service: { select: { id: true, label: true, unit: true } },
        },
        orderBy: { service: { label: 'asc' } },
      },
    },
  });

  if (!list) {
    return null;
  }

  return {
    version: list.version,
    setAt: list.createdAt,
    staffName: list.membership?.user.name ?? null,
    rates: list.rates.map(({ id, amountIdr, service }) => ({
      rateId: id,
      serviceId: service.id,
      label: service.label,
      unit: service.unit,
      amountIdr,
    })),
  };
}

class PrismaRateTransaction
  extends PrismaShopTransaction
  implements IRateTransaction
{
  findCurrentRates(scope: ShopScope) {
    return findCurrentRates(this.tx, scope);
  }

  async findRateListAction(
    { providerId, shopId }: ShopScope,
    actionId: string,
  ): Promise<{ fingerprint: string } | null> {
    // A list with an action always has a fingerprint too.
    const list = await this.tx.rateList.findFirst({
      where: { providerId, shopId, actionId },
      select: { fingerprint: true },
    });

    return list && { fingerprint: list.fingerprint ?? '' };
  }

  async createRateList(
    { providerId, shopId }: ShopScope,
    { prices, newServices, ...author }: CreateRateListData,
  ): Promise<void> {
    const scope = { providerId, shopId };

    const services = newServices.map((service) => ({
      ...service,
      serviceId: randomUUID(),
    }));

    await this.tx.service.createMany({
      data: services.map(({ serviceId, label, unit }) => ({
        ...scope,
        id: serviceId,
        label,
        unit,
      })),
    });

    const { id: rateListId } = await this.tx.rateList.create({
      data: { ...scope, ...author },
      select: { id: true },
    });

    await this.tx.rate.createMany({
      data: [...prices, ...services].map(({ serviceId, amountIdr }) => ({
        ...scope,
        rateListId,
        serviceId,
        amountIdr,
      })),
    });
  }
}

@Injectable()
export class PrismaRateRepository implements IRateRepository {
  constructor(private readonly prisma: PrismaService) {}

  findCurrent(scope: ShopScope): Promise<CurrentRates | null> {
    return findCurrentRates(this.prisma, scope);
  }

  runRateChange<T>(work: (change: IRateTransaction) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((tx) =>
      work(new PrismaRateTransaction(tx)),
    );
  }
}
