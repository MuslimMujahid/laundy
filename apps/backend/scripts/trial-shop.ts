import { randomUUID } from 'node:crypto';
import { accountsIn, type Auth } from '../src/infra/auth';
import type {
  Membership,
  OperatingMode,
  PrismaClient,
  SessionContextKind,
  Shop,
  StaffRole,
} from '../src/generated/prisma/client';

/** The illustrative services and rates in PRD section 4. */
const SERVICES = {
  cuciSetrika: { label: 'Cuci Setrika', unit: 'kg', amountIdr: 7000 },
  bedCover: { label: 'Bed Cover', unit: 'piece', amountIdr: 25_000 },
  setrikaSaja: { label: 'Setrika Saja', unit: 'kg', amountIdr: 4000 },
} as const;

type ServiceName = keyof typeof SERVICES;

export type TrialShop = {
  shop: Shop;
  serviceIds: Record<ServiceName, string>;
};

type TrialShopOptions = {
  /** The shop gets its own provider if this isn't given. */
  providerId?: string;
  operatingMode?: OperatingMode;
};

/** Creates a shop with its services and rate list 1. */
export async function createTrialShop(
  prisma: PrismaClient,
  name: string,
  options: TrialShopOptions = {},
): Promise<TrialShop> {
  const { operatingMode = 'web' } = options;

  const providerId =
    options.providerId ?? (await prisma.provider.create({ data: { name } })).id;

  const shop = await prisma.shop.create({
    data: { providerId, name, timeZone: 'Asia/Jakarta', operatingMode },
  });

  const serviceIds: TrialShop['serviceIds'] = {
    cuciSetrika: randomUUID(),
    bedCover: randomUUID(),
    setrikaSaja: randomUUID(),
  };

  await prisma.service.createMany({
    data: Object.entries(SERVICES).map(([key, { label, unit }]) => ({
      id: serviceIds[key as ServiceName],
      providerId,
      shopId: shop.id,
      label,
      unit,
    })),
  });

  const trialShop = { shop, serviceIds };

  await addRateList(prisma, trialShop, 1);

  return trialShop;
}

/** Adds a rate list, which becomes current if its version is the highest. */
export async function addRateList(
  prisma: PrismaClient,
  { shop, serviceIds }: TrialShop,
  version: number,
  changedRates: Partial<Record<ServiceName, number>> = {},
): Promise<void> {
  const scope = { providerId: shop.providerId, shopId: shop.id };

  const list = await prisma.rateList.create({
    data: { ...scope, version },
  });

  await prisma.rate.createMany({
    data: Object.entries(SERVICES).map(([key, { amountIdr }]) => ({
      ...scope,
      rateListId: list.id,
      serviceId: serviceIds[key as ServiceName],
      amountIdr: changedRates[key as ServiceName] ?? amountIdr,
    })),
  });
}

/** Creates an account that can already sign in, unlike a real one. */
export async function createAccount(
  prisma: PrismaClient,
  auth: Auth,
  account: { name: string; email: string },
  passwordHash: string,
): Promise<string> {
  const { internalAdapter } = await auth.$context;
  const userId = await (await accountsIn(auth, prisma)).create(account);

  await internalAdapter.createAccount({
    userId,
    accountId: userId,
    providerId: 'credential',
    password: passwordHash,
  });

  return userId;
}

export async function addMember(
  prisma: PrismaClient,
  { shop }: TrialShop,
  userId: string,
  roles: StaffRole[],
): Promise<Membership> {
  const scope = { providerId: shop.providerId, shopId: shop.id };

  const membership = await prisma.membership.create({
    data: { ...scope, userId },
  });

  await prisma.membershipRole.createMany({
    data: roles.map((role) => ({
      ...scope,
      membershipId: membership.id,
      role,
    })),
  });

  return membership;
}

/** Marks one session as being at the shop or remote. */
export async function markSession(
  prisma: PrismaClient,
  sessionId: string,
  membership: Membership,
  context: SessionContextKind,
): Promise<void> {
  const data = {
    providerId: membership.providerId,
    shopId: membership.shopId,
    membershipId: membership.id,
    context,
  };

  await prisma.sessionContext.upsert({
    where: { sessionId },
    create: { sessionId, ...data },
    update: data,
  });
}
