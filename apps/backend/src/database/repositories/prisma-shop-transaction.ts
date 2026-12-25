import type { Prisma } from '../../generated/prisma/client';
import { ShopScope } from '../entities';
import type { IShopTransaction } from '../interfaces';
import { findShopAccess } from './prisma-shop-access.repository';

/** The part that the transactions of every repository share. */
export class PrismaShopTransaction implements IShopTransaction {
  constructor(protected readonly tx: Prisma.TransactionClient) {}

  findAccess(sessionId: string, userId: string) {
    return findShopAccess(this.tx, sessionId, userId);
  }

  async lockShop({ shopId }: ShopScope): Promise<void> {
    await this.tx.$queryRaw`
      SELECT "id" FROM "shop" WHERE "id" = ${shopId}::uuid FOR UPDATE
    `;
  }
}
