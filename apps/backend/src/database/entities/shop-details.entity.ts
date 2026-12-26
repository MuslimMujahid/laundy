import type {
  ShopDetails as PrismaShopDetails,
  User,
} from '../../generated/prisma/client';

/** What customers can read about the shop. Null for what isn't filled in. */
export type ShopTexts = Pick<PrismaShopDetails, 'address' | 'phone' | 'terms'>;

export type ShopDetails = ShopTexts & {
  version: PrismaShopDetails['version'];
  setAt: PrismaShopDetails['createdAt'];
  /** The owner who set them. */
  staffName: User['name'];
};
