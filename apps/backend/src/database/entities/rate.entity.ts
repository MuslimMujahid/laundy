import type {
  Rate as PrismaRate,
  RateList as PrismaRateList,
  Service as PrismaService,
  User,
} from '../../generated/prisma/client';

export type ServiceRate = {
  rateId: PrismaRate['id'];
  serviceId: PrismaService['id'];
  label: PrismaService['label'];
  unit: PrismaService['unit'];
  amountIdr: PrismaRate['amountIdr'];
};

export type CurrentRates = {
  version: PrismaRateList['version'];
  setAt: PrismaRateList['createdAt'];
  /** Null for the list that was made when the shop was set up. */
  staffName: User['name'] | null;
  rates: ServiceRate[];
};
