import type {
  Rate as PrismaRate,
  RateList as PrismaRateList,
  Service as PrismaService,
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
  rates: ServiceRate[];
};
