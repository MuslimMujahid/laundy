import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../infra/prisma';
import { ShopAccess } from '../entities';
import type { IShopAccessRepository } from '../interfaces';

export async function findShopAccess(
  db: Prisma.TransactionClient,
  sessionId: string,
  userId: string,
): Promise<ShopAccess | null> {
  const row = await db.sessionContext.findFirst({
    where: { sessionId, membership: { userId, active: true } },
    select: {
      providerId: true,
      shopId: true,
      membershipId: true,
      context: true,
      shop: { select: { name: true, timeZone: true, operatingMode: true } },
      membership: { select: { roles: { select: { role: true } } } },
    },
  });

  if (!row) {
    return null;
  }

  return {
    providerId: row.providerId,
    shopId: row.shopId,
    shopName: row.shop.name,
    timeZone: row.shop.timeZone,
    operatingMode: row.shop.operatingMode,
    membershipId: row.membershipId,
    roles: row.membership.roles.map(({ role }) => role),
    context: row.context,
  };
}

@Injectable()
export class PrismaShopAccessRepository implements IShopAccessRepository {
  constructor(private readonly prisma: PrismaService) {}

  find(sessionId: string, userId: string): Promise<ShopAccess | null> {
    return findShopAccess(this.prisma, sessionId, userId);
  }
}
