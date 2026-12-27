import type { Promo as PrismaPromo } from '../../generated/prisma/client';

/** A discount that an owner decided on. Its terms never change. */
export type Promo = Pick<
  PrismaPromo,
  'id' | 'name' | 'percent' | 'amountIdr' | 'minimumIdr'
> & {
  /** The services that it applies to. None means the whole order. */
  services: { serviceId: string; label: string }[];
  /** Days on the shop's calendar, such as "2026-12-26", both included. */
  firstDay: string | null;
  lastDay: string | null;
};

/** A promo with who created and ended it. */
export type OwnedPromo = Promo & {
  createdAt: Date;
  createdBy: string;
  /** Both null until an owner ends it. */
  endedAt: Date | null;
  endedBy: string | null;
};

/** What a ticket's promo takes off. */
export type Discount = {
  /** 0 once a correction made the order too small for the promo. */
  amountIdr: number;
  promo: Promo;
};
