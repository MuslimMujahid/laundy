import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infra/prisma';
import type { Pickup, PickupTerms, ShopScope } from '../entities';
import type {
  IPickupRepository,
  IPickupTransaction,
  PickupActionData,
  SavePickupChangeData,
} from '../interfaces';
import { findDeliverySettings } from './prisma-delivery-settings.repository';
import { PrismaShopTransaction } from './prisma-shop-transaction';

const termsSelect = {
  customerName: true,
  customerPhone: true,
  address: true,
  note: true,
  pickupAt: true,
} as const;

const pickupSelect = {
  id: true,
  number: true,
  state: true,
  revision: true,
  endedAt: true,
  ...termsSelect,
  ticket: { select: { reference: true } },
  changes: {
    select: {
      actionId: true,
      kind: true,
      reason: true,
      createdAt: true,
      ...termsSelect,
      membership: { select: { user: { select: { name: true } } } },
    },
    orderBy: { revision: 'desc' },
  },
} as const satisfies Prisma.PickupSelect;

type PickupRow = Prisma.PickupGetPayload<{ select: typeof pickupSelect }>;

/** J is for "jemput". It never looks like the reference of a ticket. */
export const formatPickupReference = (number: number): string =>
  `J-${String(number).padStart(4, '0')}`;

const toPickup = ({
  number,
  ticket,
  changes,
  ...pickup
}: PickupRow): Pickup => ({
  ...pickup,
  reference: formatPickupReference(number),
  ticketReference: ticket?.reference ?? null,
  changes: changes.map(
    ({ actionId, kind, reason, createdAt, membership, ...values }) => ({
      actionId,
      kind,
      reason,
      terms: toTerms(values),
      staffName: membership.user.name,
      changedAt: createdAt,
    }),
  ),
});

/** The database refuses some of them without the others. */
function toTerms({
  customerName,
  customerPhone,
  address,
  note,
  pickupAt,
}: {
  [Key in keyof PickupTerms]: PickupTerms[Key] | null;
}): PickupTerms | null {
  return customerName !== null &&
    customerPhone !== null &&
    address !== null &&
    pickupAt
    ? { customerName, customerPhone, address, note, pickupAt }
    : null;
}

export async function findPickup(
  db: Prisma.TransactionClient,
  { providerId, shopId }: ShopScope,
  pickupId: string,
): Promise<Pickup | null> {
  const pickup = await db.pickup.findFirst({
    where: { id: pickupId, providerId, shopId },
    select: pickupSelect,
  });

  return pickup && toPickup(pickup);
}

const toChangeRow = ({ at, ...action }: PickupActionData) => ({
  ...action,
  createdAt: at,
});

class PrismaPickupTransaction
  extends PrismaShopTransaction
  implements IPickupTransaction
{
  findDeliverySettings(scope: ShopScope) {
    return findDeliverySettings(this.tx, scope);
  }

  findPickup(scope: ShopScope, pickupId: string) {
    return findPickup(this.tx, scope, pickupId);
  }

  async findPickupAction({ providerId, shopId }: ShopScope, actionId: string) {
    const action = await this.tx.pickupChange.findFirst({
      where: { providerId, shopId, actionId },
      select: { fingerprint: true, pickup: { select: pickupSelect } },
    });

    return action && { ...action, pickup: toPickup(action.pickup) };
  }

  async createPickup(
    { providerId, shopId }: ShopScope,
    { terms, action }: { terms: PickupTerms; action: PickupActionData },
  ): Promise<Pickup> {
    const shop = await this.tx.shop.update({
      where: { id: shopId },
      data: { nextPickupNumber: { increment: 1 } },
      select: { nextPickupNumber: true },
    });

    const { id: pickupId } = await this.tx.pickup.create({
      data: {
        ...terms,
        providerId,
        shopId,
        number: shop.nextPickupNumber - 1,
      },
      select: { id: true },
    });

    await this.tx.pickupChange.create({
      data: {
        ...toChangeRow(action),
        ...terms,
        providerId,
        shopId,
        pickupId,
        kind: 'requested',
        revision: 1,
      },
    });

    return this.loadPickup(pickupId);
  }

  async savePickupChange(
    { providerId, shopId }: ShopScope,
    { pickupId, kind, revision, terms, reason, action }: SavePickupChangeData,
  ): Promise<Pickup> {
    await this.tx.pickup.update({
      where: { id: pickupId, providerId, shopId },
      data: {
        ...terms,
        revision,
        ...(kind === 'arrived' ? { state: 'at_shop' } : {}),
        ...(kind === 'cancelled'
          ? { state: 'cancelled', endedAt: action.at }
          : {}),
      },
    });

    await this.tx.pickupChange.create({
      data: {
        ...toChangeRow(action),
        ...terms,
        providerId,
        shopId,
        pickupId,
        kind,
        revision,
        reason,
      },
    });

    return this.loadPickup(pickupId);
  }

  private async loadPickup(id: string): Promise<Pickup> {
    return toPickup(
      await this.tx.pickup.findUniqueOrThrow({
        where: { id },
        select: pickupSelect,
      }),
    );
  }
}

@Injectable()
export class PrismaPickupRepository implements IPickupRepository {
  constructor(private readonly prisma: PrismaService) {}

  find(scope: ShopScope, pickupId: string): Promise<Pickup | null> {
    return findPickup(this.prisma, scope, pickupId);
  }

  async findCurrent(
    { providerId, shopId }: ShopScope,
    endedSince: Date,
  ): Promise<Pickup[]> {
    const pickups = await this.prisma.pickup.findMany({
      where: {
        providerId,
        shopId,
        OR: [{ endedAt: null }, { endedAt: { gte: endedSince } }],
      },
      orderBy: [{ pickupAt: 'asc' }, { number: 'asc' }],
      select: pickupSelect,
    });

    return pickups.map(toPickup);
  }

  runChange<T>(work: (change: IPickupTransaction) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((tx) =>
      work(new PrismaPickupTransaction(tx)),
    );
  }
}
