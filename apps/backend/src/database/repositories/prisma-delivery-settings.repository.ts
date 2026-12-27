import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infra/prisma';
import type { Courier, DeliverySettings, ShopScope } from '../entities';
import type {
  IDeliverySettingsRepository,
  IDeliverySettingsTransaction,
  SaveDeliverySettingsData,
} from '../interfaces';
import { PrismaShopTransaction } from './prisma-shop-transaction';

export const feeSelect = {
  id: true,
  name: true,
  amountIdr: true,
} as const satisfies Prisma.DeliveryFeeSelect;

/** Those with the highest version are the current ones. */
export async function findDeliverySettings(
  db: Prisma.TransactionClient,
  { providerId, shopId }: ShopScope,
): Promise<DeliverySettings | null> {
  const settings = await db.deliverySettings.findFirst({
    where: { providerId, shopId },
    orderBy: { version: 'desc' },
    select: {
      version: true,
      offersDelivery: true,
      offersPickup: true,
      createdAt: true,
      membership: { select: { user: { select: { name: true } } } },
      fees: { select: feeSelect, orderBy: { position: 'asc' } },
    },
  });

  if (!settings) {
    return null;
  }

  const { createdAt, membership, ...current } = settings;

  return { ...current, savedAt: createdAt, staffName: membership.user.name };
}

class PrismaDeliverySettingsTransaction
  extends PrismaShopTransaction
  implements IDeliverySettingsTransaction
{
  findDeliverySettings(scope: ShopScope) {
    return findDeliverySettings(this.tx, scope);
  }

  findSettingsAction({ providerId, shopId }: ShopScope, actionId: string) {
    return this.tx.deliverySettings.findFirst({
      where: { providerId, shopId, actionId },
      select: { fingerprint: true },
    });
  }

  async saveSettings(
    { providerId, shopId }: ShopScope,
    { fees, ...settings }: SaveDeliverySettingsData,
  ): Promise<void> {
    const { id: settingsId } = await this.tx.deliverySettings.create({
      data: { ...settings, providerId, shopId },
      select: { id: true },
    });

    await this.tx.deliveryFee.createMany({
      data: fees.map((fee, position) => ({
        ...fee,
        providerId,
        shopId,
        settingsId,
        position,
      })),
    });
  }
}

@Injectable()
export class PrismaDeliverySettingsRepository implements IDeliverySettingsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findCurrent(scope: ShopScope): Promise<DeliverySettings | null> {
    return findDeliverySettings(this.prisma, scope);
  }

  async findCouriers({ providerId, shopId }: ShopScope): Promise<Courier[]> {
    const members = await this.prisma.membership.findMany({
      where: { providerId, shopId, active: true },
      orderBy: [{ user: { name: 'asc' } }, { id: 'asc' }],
      select: { id: true, user: { select: { name: true } } },
    });

    return members.map(({ id, user }) => ({
      membershipId: id,
      name: user.name,
    }));
  }

  runChange<T>(
    work: (change: IDeliverySettingsTransaction) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction((tx) =>
      work(new PrismaDeliverySettingsTransaction(tx)),
    );
  }
}
