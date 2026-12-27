import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { App } from 'supertest/types';
import { AuthService } from '@thallesp/nestjs-better-auth';
import {
  addMember,
  createAccount,
  createTrialShop,
  type TrialShop,
} from '../scripts/trial-shop';
import type {
  CustomerCheck,
  HoldKind,
  HoldProof,
  LineChangeKind,
  LineProgress,
  Membership,
  MessageKind,
  OperatingMode,
  PaymentMethod,
  StaffRole,
  TicketCheckResult,
  TripResult,
} from '../src/generated/prisma/client';
import type { Auth } from '../src/infra/auth';
import { PrismaService } from '../src/infra/prisma';
import {
  createShopComputerKey,
  hashShopComputerKey,
  SHOP_COMPUTER_COOKIE,
  SHOP_COMPUTER_COOKIE_AGE,
} from '../src/shared/sessions';
import { createTestApp } from './create-test-app';

export const PASSWORD = 'correct-horse-battery';

export type TicketBody = {
  id: string;
  reference: string;
  customerName: string;
  customerPhone: string | null;
  promisedAt: string;
  timeZone: string;
  totalIdr: number;
  status: LineProgress | 'out_for_delivery' | 'collected' | 'cancelled';
  revision: number;
  readyAt: string | null;
  outAt: string | null;
  lines: {
    id: string;
    label: string;
    quantity: number;
    unitPriceIdr: number;
    amountIdr: number;
    progress: LineProgress;
    revision: number;
    completedAt: string | null;
  }[];
  discount: { amountIdr: number; promo: PromoBody } | null;
  delivery: DeliveryBody | null;
  fee: FeeBody | null;
  pickup: { reference: string } | null;
  deliveryChanges: {
    actionId: string;
    revision: number;
    before: DeliveryTermsBody;
    after: DeliveryTermsBody;
    checkedBy: CustomerCheck | null;
    addedPhone: string | null;
    staffName: string;
    changedAt: string;
  }[];
  trips: {
    actionId: string;
    courierName: string;
    staffName: string;
    departedAt: string;
    outcome: {
      actionId: string;
      result: TripResult;
      receivedBy: string | null;
      returnReason: string | null;
      staffName: string;
      endedAt: string;
    } | null;
  }[];
  changes: {
    actionId: string;
    lineId: string;
    kind: LineChangeKind;
    reason: string | null;
    staffName: string;
    changedAt: string;
  }[];
  payment: {
    actionId: string;
    amountIdr: number;
    method: PaymentMethod | null;
    hasPhoto: boolean;
    missingPhotoReason: string | null;
    staffName: string;
    recordedAt: string;
  } | null;
  collection: {
    actionId: string;
    staffName: string;
    collectedAt: string;
  } | null;
  holds: {
    actionId: string;
    kind: HoldKind;
    reason: string;
    staffName: string;
    openedAt: string;
    resolution: {
      actionId: string;
      note: string;
      proof: HoldProof | null;
      staffName: string;
      resolvedAt: string;
    } | null;
  }[];
  corrections: {
    actionId: string;
    revision: number;
    reason: string;
    before: TicketDetailsBody;
    after: TicketDetailsBody;
    lines: {
      lineId: string;
      before: { quantity: number; amountIdr: number };
      after: { quantity: number; amountIdr: number };
    }[];
    staffName: string;
    correctedAt: string;
  }[];
  cancellation: {
    actionId: string;
    reason: string;
    refundMethod: PaymentMethod | null;
    staffName: string;
    cancelledAt: string;
  } | null;
  recovery: { recordsUntil: string; startedAt: string } | null;
  checks: {
    actionId: string;
    result: TicketCheckResult;
    recordsUntil: string;
    startedAt: string;
    staffName: string;
    checkedAt: string;
  }[];
  whatsappUpdates: boolean;
  messages: {
    kind: MessageKind;
    phone: string;
    state: 'sent' | 'waiting' | 'failed';
    sentAt?: string;
    reason?: string;
  }[];
};

export type FeeBody = { id: string; name: string; amountIdr: number };

type DeliveryBody = { address: string; note: string | null; deliverAt: string };

type DeliveryTermsBody = {
  delivery: DeliveryBody | null;
  fee: FeeBody | null;
  totalIdr: number;
};

type TicketDetailsBody = {
  customerName: string;
  customerPhone: string | null;
  promisedAt: string;
  totalIdr: number;
  discountIdr: number;
};

export type PromoBody = {
  id: string;
  name: string;
  percent: number | null;
  amountIdr: number | null;
  minimumIdr: number | null;
  services: { serviceId: string; label: string }[];
  firstDay: string | null;
  lastDay: string | null;
};

/** Only the first two have access to the shop. */
export type SignInPlace =
  'shop' | 'shop with a code' | 'remote' | 'password only elsewhere';

export type Staff = {
  browser: ReturnType<typeof request.agent>;
  sessionId: string;
  membership: Membership;
};

/** The Rp54,000 order from PRD section 4. */
export function exampleOrder({ serviceIds }: TrialShop) {
  return {
    actionId: randomUUID(),
    rateListVersion: 1,
    customerName: 'Ibu Sari',
    promisedAt: '2099-12-28T14:00:00+07:00',
    lines: [
      { serviceId: serviceIds.cuciSetrika, quantity: 300 },
      { serviceId: serviceIds.bedCover, quantity: 1 },
      { serviceId: serviceIds.setrikaSaja, quantity: 200 },
    ],
  };
}

/** Starts the app for one test file, with helpers to set up shops and staff. */
export function useShopApp() {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let auth: Auth;
  let frontendUrl: string;
  let passwordHash: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    auth = app.get<AuthService<Auth>>(AuthService).instance;
    passwordHash = await (await auth.$context).password.hash(PASSWORD);
    frontendUrl = app.get(ConfigService).getOrThrow<string>('FRONTEND_URL');
  });

  afterAll(async () => {
    await app.close();
  });

  /** A browser on the frontend: it sends its origin and keeps its cookies. */
  function openBrowser() {
    return request.agent(app.getHttpServer()).set('Origin', frontendUrl);
  }

  /** A browser that an owner registered. Who signs in on it is at the shop. */
  async function openShopBrowser({
    id,
    providerId,
    shopId,
  }: Pick<Membership, 'id' | 'providerId' | 'shopId'>) {
    const key = createShopComputerKey();

    const { name } = (await auth.$context).createAuthCookie(
      SHOP_COMPUTER_COOKIE,
      SHOP_COMPUTER_COOKIE_AGE,
    );

    const { id: computerId } = await prisma.shopComputer.create({
      data: {
        providerId,
        shopId,
        name: 'Counter',
        keyHash: hashShopComputerKey(key),
        registeredById: id,
        registeredSessionId: 'test',
        actionId: randomUUID(),
        fingerprint: 'test',
      },
    });

    return {
      browser: openBrowser().set('Cookie', `${name}=${key}`),
      computerId,
      key,
    };
  }

  /** The database outlives the test run, so everyone gets a new email. */
  async function createPerson(name: string) {
    const email = `${randomUUID()}@example.com`;

    const userId = await createAccount(
      prisma,
      auth,
      { name, email },
      passwordHash,
    );

    return { email, userId };
  }

  async function signInAs(name: string) {
    const person = await createPerson(name);
    const browser = openBrowser();
    const sessionId = await signInOn(browser, person.email);

    return { ...person, browser, sessionId };
  }

  /** Returns the ID of the new session. */
  async function signInOn(
    browser: ReturnType<typeof openBrowser>,
    email: string,
  ): Promise<string> {
    await browser
      .post('/api/auth/sign-in/email')
      .send({ email, password: PASSWORD })
      .expect(200);

    const { id } = await prisma.session.findFirstOrThrow({
      where: { user: { email } },
      orderBy: { createdAt: 'desc' },
    });

    return id;
  }

  async function signInStaff(
    trialShop: TrialShop,
    roles: StaffRole[] = ['counter'],
    where: SignInPlace = 'shop',
  ): Promise<Staff> {
    const { email, userId } = await createPerson('Staff');
    const membership = await addMember(prisma, trialShop, userId, roles);

    const browser =
      where === 'shop' || where === 'shop with a code'
        ? (await openShopBrowser(membership)).browser
        : openBrowser();

    const sessionId = await signInOn(browser, email);

    if (where === 'remote' || where === 'shop with a code') {
      // What entering a code does. `second-factor.e2e-spec.ts` really does so.
      await prisma.session.update({
        where: { id: sessionId },
        data: { secondFactor: true },
      });
    }

    return { browser, sessionId, membership };
  }

  /** Creates a shop, by default web-only and with its own provider. */
  function createShop(
    providerId?: string,
    operatingMode?: OperatingMode,
  ): Promise<TrialShop> {
    return createTrialShop(prisma, `Shop ${randomUUID()}`, {
      providerId,
      operatingMode,
    });
  }

  async function save(staff: Staff, order: object): Promise<TicketBody> {
    const response = await staff.browser
      .post('/tickets')
      .send({ membershipId: staff.membership.id, ...order })
      .expect(201);

    return (response.body as { data: TicketBody }).data;
  }

  return {
    get app() {
      return app;
    },
    get prisma() {
      return prisma;
    },
    openBrowser,
    openShopBrowser,
    signInAs,
    signInOn,
    signInStaff,
    createShop,
    save,
  };
}
