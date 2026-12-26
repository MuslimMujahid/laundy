import type { ShopComputer as PrismaShopComputer } from '../../generated/prisma/client';

/** A browser that an owner registered as a computer in the shop, or did. */
export type ShopComputer = Pick<
  PrismaShopComputer,
  'id' | 'name' | 'registeredAt' | 'removedAt'
> & {
  /** The names of the owners who did it. */
  registeredBy: string;
  removedBy: string | null;
};
