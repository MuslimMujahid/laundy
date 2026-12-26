import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infra/prisma';
import { ShopComputer, ShopScope } from '../entities';
import type {
  IShopComputerRepository,
  IShopComputerTransaction,
  RegisterShopComputerData,
  ShopComputerAuthor,
} from '../interfaces';
import { PrismaShopTransaction } from './prisma-shop-transaction';

const OWNER_NAME = { select: { user: { select: { name: true } } } } as const;

/** Never the hash of the key, which nothing outside needs. */
const COMPUTER_FIELDS = {
  id: true,
  name: true,
  registeredAt: true,
  registeredBy: OWNER_NAME,
  removedAt: true,
  removedBy: OWNER_NAME,
} satisfies Prisma.ShopComputerSelect;

type ComputerRow = Prisma.ShopComputerGetPayload<{
  select: typeof COMPUTER_FIELDS;
}>;

const toShopComputer = ({
  registeredBy,
  removedBy,
  ...computer
}: ComputerRow): ShopComputer => ({
  ...computer,
  registeredBy: registeredBy.user.name,
  removedBy: removedBy?.user.name ?? null,
});

class PrismaShopComputerTransaction
  extends PrismaShopTransaction
  implements IShopComputerTransaction
{
  async find(
    { providerId, shopId }: ShopScope,
    id: string,
  ): Promise<ShopComputer | null> {
    const row = await this.tx.shopComputer.findFirst({
      where: { providerId, shopId, id },
      select: COMPUTER_FIELDS,
    });

    return row && toShopComputer(row);
  }

  findAction({ providerId, shopId }: ShopScope, actionId: string) {
    return this.tx.shopComputer.findFirst({
      where: { providerId, shopId, actionId },
      select: { id: true, fingerprint: true },
    });
  }

  async register(
    { providerId, shopId }: ShopScope,
    { author, ...data }: RegisterShopComputerData,
  ): Promise<ShopComputer> {
    const row = await this.tx.shopComputer.create({
      data: {
        providerId,
        shopId,
        registeredById: author.membershipId,
        registeredSessionId: author.sessionId,
        ...data,
      },
      select: COMPUTER_FIELDS,
    });

    return toShopComputer(row);
  }

  async replaceKey(id: string, keyHash: string): Promise<void> {
    await this.tx.shopComputer.update({
      where: { id },
      data: { keyHash },
      select: { id: true },
    });
  }

  async remove(
    id: string,
    { membershipId, sessionId }: ShopComputerAuthor,
  ): Promise<ShopComputer> {
    const row = await this.tx.shopComputer.update({
      where: { id },
      data: {
        removedAt: new Date(),
        removedById: membershipId,
        removedSessionId: sessionId,
      },
      select: COMPUTER_FIELDS,
    });

    return toShopComputer(row);
  }
}

@Injectable()
export class PrismaShopComputerRepository implements IShopComputerRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll({ providerId, shopId }: ShopScope): Promise<ShopComputer[]> {
    const rows = await this.prisma.shopComputer.findMany({
      where: { providerId, shopId },
      orderBy: [{ registeredAt: 'desc' }, { id: 'asc' }],
      select: COMPUTER_FIELDS,
    });

    return rows.map(toShopComputer);
  }

  runChange<T>(
    work: (change: IShopComputerTransaction) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction((tx) =>
      work(new PrismaShopComputerTransaction(tx)),
    );
  }
}
