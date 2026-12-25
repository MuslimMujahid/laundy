import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infra/prisma';
import { CurrentRates, ShopScope } from '../entities';
import type { IRateRepository } from '../interfaces';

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
    rates: list.rates.map(({ id, amountIdr, service }) => ({
      rateId: id,
      serviceId: service.id,
      label: service.label,
      unit: service.unit,
      amountIdr,
    })),
  };
}

@Injectable()
export class PrismaRateRepository implements IRateRepository {
  constructor(private readonly prisma: PrismaService) {}

  findCurrent(scope: ShopScope): Promise<CurrentRates | null> {
    return findCurrentRates(this.prisma, scope);
  }
}
