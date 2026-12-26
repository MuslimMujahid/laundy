import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infra/prisma';
import { ShopDetails, ShopScope } from '../entities';
import type {
  CreateShopDetailsData,
  IShopDetailsRepository,
  IShopDetailsTransaction,
} from '../interfaces';
import { PrismaShopTransaction } from './prisma-shop-transaction';

/** The highest version is the current one. */
async function findCurrentDetails(
  db: Prisma.TransactionClient,
  { providerId, shopId }: ShopScope,
): Promise<ShopDetails | null> {
  const details = await db.shopDetails.findFirst({
    where: { providerId, shopId },
    orderBy: { version: 'desc' },
    select: {
      version: true,
      address: true,
      phone: true,
      terms: true,
      createdAt: true,
      membership: { select: { user: { select: { name: true } } } },
    },
  });

  if (!details) {
    return null;
  }

  const { createdAt, membership, ...texts } = details;

  return { ...texts, setAt: createdAt, staffName: membership.user.name };
}

class PrismaShopDetailsTransaction
  extends PrismaShopTransaction
  implements IShopDetailsTransaction
{
  findCurrentDetails(scope: ShopScope) {
    return findCurrentDetails(this.tx, scope);
  }

  findDetailsAction({ providerId, shopId }: ShopScope, actionId: string) {
    return this.tx.shopDetails.findFirst({
      where: { providerId, shopId, actionId },
      select: { fingerprint: true },
    });
  }

  async createDetails(
    { providerId, shopId }: ShopScope,
    data: CreateShopDetailsData,
  ): Promise<void> {
    await this.tx.shopDetails.create({
      data: { ...data, providerId, shopId },
      select: { id: true },
    });
  }
}

@Injectable()
export class PrismaShopDetailsRepository implements IShopDetailsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findCurrent(scope: ShopScope): Promise<ShopDetails | null> {
    return findCurrentDetails(this.prisma, scope);
  }

  runDetailsChange<T>(
    work: (change: IShopDetailsTransaction) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction((tx) =>
      work(new PrismaShopDetailsTransaction(tx)),
    );
  }
}
