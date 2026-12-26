import { randomUUID } from 'node:crypto';
import { addRateList } from '../scripts/trial-shop';
import {
  RATE_REPOSITORY,
  type IRateRepository,
} from '../src/database/interfaces';
import {
  exampleOrder,
  useShopApp,
  type Staff,
  type TicketBody,
} from './shop-fixtures';

type PriceListBody = {
  version: number;
  setAt: string | null;
  staffName: string | null;
  services: {
    serviceId: string;
    label: string;
    unit: 'kg' | 'piece';
    amountIdr: number;
  }[];
};

type Changes = {
  /** New prices by service name. Null means no longer offered. */
  prices?: Record<string, number | null>;
  /** Sent as it is, instead of a list made from `prices`. */
  sentPrices?: unknown;
  newServices?: unknown[];
  [field: string]: unknown;
};

const SPREI = { label: 'Sprei', unit: 'piece', amountIdr: 10_000 };

describe('Service prices (e2e)', () => {
  const context = useShopApp();

  async function setUp(providerId?: string) {
    const shop = await context.createShop(providerId);
    const owner = await context.signInStaff(shop, ['owner']);

    return { shop, owner, list: await load(owner) };
  }

  async function load(owner: Staff): Promise<PriceListBody> {
    const response = await owner.browser.get('/rates').expect(200);

    return (response.body as { data: PriceListBody }).data;
  }

  function send(
    owner: Staff,
    list: PriceListBody,
    { prices = {}, sentPrices, ...changes }: Changes,
  ) {
    const listed = list.services.flatMap(({ serviceId, label, amountIdr }) => {
      const price = prices[label];

      return price === null
        ? []
        : [{ serviceId, amountIdr: price ?? amountIdr }];
    });

    return owner.browser.post('/rates').send({
      actionId: randomUUID(),
      membershipId: owner.membership.id,
      expectedVersion: list.version,
      prices: sentPrices ?? listed,
      newServices: [],
      ...changes,
    });
  }

  async function set(owner: Staff, list: PriceListBody, changes: Changes) {
    const response = await send(owner, list, changes).expect(201);

    return (response.body as { data: PriceListBody }).data;
  }

  async function expectRefusal(
    request: ReturnType<typeof send>,
    status: number,
    code: string,
  ) {
    const response = await request.expect(status);

    expect(response.body).toMatchObject({ error: { code } });
  }

  const priceOf = ({ services }: PriceListBody, name: string) =>
    services.find(({ label }) => label === name)?.amountIdr;

  const reload = async (staff: Staff, { reference }: TicketBody) => {
    const response = await staff.browser
      .get(`/tickets/by-reference/${reference}`)
      .expect(200);

    return (response.body as { data: TicketBody }).data;
  };

  /** Every list of the shop, with how many rates it has. */
  const storedLists = (shopId: string) =>
    context.prisma.rateList.findMany({
      where: { shopId },
      orderBy: { version: 'asc' },
      select: { version: true, _count: { select: { rates: true } } },
    });

  const FIRST_LIST = [{ version: 1, _count: { rates: 3 } }];

  describe('a price change', () => {
    it('counts for the next order, never for a saved one', async () => {
      const { shop, owner, list } = await setUp();
      const staff = await context.signInStaff(shop);
      const before = await context.save(staff, exampleOrder(shop));

      const changed = await set(owner, list, {
        prices: { 'Cuci Setrika': 8000 },
      });

      const after = await context.save(staff, {
        ...exampleOrder(shop),
        rateListVersion: changed.version,
      });

      expect([before.totalIdr, after.totalIdr]).toEqual([54_000, 57_000]);
      await expect(reload(staff, before)).resolves.toEqual(before);
    });

    it('shows who set the prices and when', async () => {
      const { owner, list } = await setUp();

      expect(list).toMatchObject({ version: 1, staffName: null });

      expect(list.services.map(({ label, unit }) => [label, unit])).toEqual([
        ['Bed Cover', 'piece'],
        ['Cuci Setrika', 'kg'],
        ['Setrika Saja', 'kg'],
      ]);

      const startedAt = Date.now();
      const saved = await set(owner, list, { prices: { 'Bed Cover': 30_000 } });

      expect(saved).toMatchObject({ version: 2, staffName: 'Staff' });
      expect(priceOf(saved, 'Bed Cover')).toBe(30_000);
      expect(Date.parse(saved.setAt ?? '')).toBeGreaterThanOrEqual(startedAt);
      await expect(load(owner)).resolves.toEqual(saved);
    });

    it('adds a service and stops offering another', async () => {
      const { shop, owner, list } = await setUp();
      const staff = await context.signInStaff(shop);
      const ticket = await context.save(staff, exampleOrder(shop));

      await set(owner, list, {
        prices: { 'Setrika Saja': null },
        newServices: [{ ...SPREI, label: '  Sprei   besar ' }],
      });

      const response = await staff.browser.get('/rates/current').expect(200);
      const { data } = response.body as { data: PriceListBody };

      expect(data.services.map(({ label }) => label)).toEqual([
        'Bed Cover',
        'Cuci Setrika',
        'Sprei besar',
      ]);

      const { serviceId } = data.services[2] ?? {};

      const order = {
        ...exampleOrder(shop),
        rateListVersion: 2,
        lines: [{ serviceId, quantity: 2 }],
      };

      const saved = await context.save(staff, order);

      expect(saved.totalIdr).toBe(20_000);

      // The service that is no longer offered can't be ordered any more.
      await staff.browser
        .post('/tickets')
        .send({
          ...exampleOrder(shop),
          membershipId: staff.membership.id,
          rateListVersion: 2,
        })
        .expect(400);

      await expect(reload(staff, ticket)).resolves.toEqual(ticket);
    });

    it('can offer a service again under its old name', async () => {
      const { owner, list } = await setUp();
      const without = await set(owner, list, { prices: { 'Bed Cover': null } });

      const saved = await set(owner, without, {
        newServices: [{ label: 'Bed Cover', unit: 'kg', amountIdr: 9000 }],
      });

      expect(saved.services).toHaveLength(3);
      expect(priceOf(saved, 'Bed Cover')).toBe(9000);
    });

    it('sets the first prices of a new shop', async () => {
      const provider = await context.prisma.provider.create({
        data: { name: 'New provider' },
      });

      const shop = await context.prisma.shop.create({
        data: {
          providerId: provider.id,
          name: 'New shop',
          timeZone: 'Asia/Jakarta',
          operatingMode: 'web',
        },
      });

      const trialShop = {
        shop,
        serviceIds: { cuciSetrika: '', bedCover: '', setrikaSaja: '' },
      };

      const owner = await context.signInStaff(trialShop, ['owner', 'counter']);

      await owner.browser.get('/rates/current').expect(404);

      const list = await load(owner);

      expect(list).toEqual({
        version: 0,
        setAt: null,
        staffName: null,
        services: [],
      });

      const saved = await set(owner, list, { newServices: [SPREI] });

      expect(saved.version).toBe(1);

      const ticket = await context.save(owner, {
        ...exampleOrder(trialShop),
        lines: [{ serviceId: saved.services[0]?.serviceId, quantity: 1 }],
      });

      expect(ticket.totalIdr).toBe(10_000);
    });

    it('reads a service ID in capitals', async () => {
      const { owner, list } = await setUp();

      const saved = await set(owner, list, {
        sentPrices: list.services.map(({ serviceId, amountIdr }) => ({
          serviceId: serviceId.toUpperCase(),
          amountIdr: amountIdr + 1,
        })),
      });

      expect(priceOf(saved, 'Bed Cover')).toBe(25_001);
    });

    it('is possible for a remote owner', async () => {
      const { shop } = await setUp();
      const owner = await context.signInStaff(shop, ['owner'], 'remote');

      const saved = await set(owner, await load(owner), {
        prices: { 'Bed Cover': 30_000 },
      });

      expect(saved.version).toBe(2);
    });

    it.each(['mobile', 'hybrid'] as const)(
      'is possible in a %s shop',
      async (mode) => {
        const shop = await context.createShop(undefined, mode);
        const owner = await context.signInStaff(shop, ['owner']);

        await set(owner, await load(owner), {
          prices: { 'Bed Cover': 30_000 },
        });
      },
    );
  });

  describe('a list that is refused', () => {
    const withService = (changes: object): Changes => ({
      newServices: [{ ...SPREI, ...changes }],
    });

    it.each<[string, Changes | ((list: PriceListBody) => Changes)]>([
      ['no change', {}],
      [
        'no services',
        {
          prices: {
            'Cuci Setrika': null,
            'Bed Cover': null,
            'Setrika Saja': null,
          },
        },
      ],
      ['a price of 0', { prices: { 'Bed Cover': 0 } }],
      ['a price of 1.5', { prices: { 'Bed Cover': 1.5 } }],
      ['a price too high', { prices: { 'Bed Cover': 10_000_001 } }],
      ['a new price of 0', withService({ amountIdr: 0 })],
      ['a new price too high', withService({ amountIdr: 10_000_001 })],
      ['a blank name', withService({ label: ' ' })],
      ['a name too long', withService({ label: 'x'.repeat(61) })],
      ['an unknown unit', withService({ unit: 'metre' })],
      ['a name in other letters', withService({ label: ' bed  COVER ' })],
      ['the same new name twice', { newServices: [SPREI, SPREI] }],
      [
        'more than 100 services',
        {
          newServices: Array.from({ length: 98 }, (_, index) => ({
            ...SPREI,
            label: `Sprei ${index}`,
          })),
        },
      ],
      [
        'an unknown service',
        ({ services }) => ({
          sentPrices: [...services, { serviceId: randomUUID(), amountIdr: 1 }],
        }),
      ],
      [
        'a service twice',
        ({ services: [first, ...others] }) => ({
          sentPrices: [
            first,
            { serviceId: first?.serviceId.toUpperCase(), amountIdr: 1 },
            ...others,
          ],
        }),
      ],
      ['prices that are not a list', { sentPrices: 'free' }],
      ['no list of new services', { newServices: undefined }],
    ])('has %s', async (_, given) => {
      const { shop, owner, list } = await setUp();
      const changes = typeof given === 'function' ? given(list) : given;

      await expectRefusal(send(owner, list, changes), 400, 'BAD_REQUEST');
      await expect(load(owner)).resolves.toEqual(list);
      await expect(storedLists(shop.shop.id)).resolves.toEqual(FIRST_LIST);
    });

    it('takes 100 services and the highest price', async () => {
      const { owner, list } = await setUp();

      const saved = await set(owner, list, {
        newServices: Array.from({ length: 97 }, (_, index) => ({
          label: `Sprei ${index}`,
          unit: 'kg',
          amountIdr: 10_000_000,
        })),
      });

      expect(saved.services).toHaveLength(100);
    });

    it("uses another shop's service", async () => {
      const own = await setUp();
      const other = await setUp();
      const sibling = await setUp(own.shop.shop.providerId);

      for (const { shop, list } of [other, sibling]) {
        await expectRefusal(
          send(own.owner, list, { prices: { 'Bed Cover': 1 } }),
          400,
          'BAD_REQUEST',
        );

        await expect(storedLists(shop.shop.id)).resolves.toEqual(FIRST_LIST);
      }

      await expect(load(own.owner)).resolves.toEqual(own.list);
      await expect(load(other.owner)).resolves.toEqual(other.list);
      await expect(load(sibling.owner)).resolves.toEqual(sibling.list);
    });

    it('is based on prices that have changed', async () => {
      const { owner, list } = await setUp();
      const saved = await set(owner, list, { prices: { 'Bed Cover': 30_000 } });

      await expectRefusal(
        send(owner, list, { prices: { 'Cuci Setrika': 8000 } }),
        409,
        'RATES_CHANGED',
      );

      await expect(load(owner)).resolves.toEqual(saved);
    });
  });

  describe('someone without the right to set prices', () => {
    it.each<[string, Parameters<typeof context.signInStaff>[1], boolean]>([
      ['counter staff', ['counter'], true],
      ['processing staff', ['processing'], true],
      ['someone without a role', [], true],
      ['an owner elsewhere with only a password', ['owner'], false],
    ])('is %s', async (_, roles, isAtShop) => {
      const { shop, owner, list } = await setUp();

      const other = await context.signInStaff(
        shop,
        roles,
        isAtShop ? 'shop' : 'password only elsewhere',
      );

      await other.browser.get('/rates').expect(403);

      await expectRefusal(
        send(other, list, { prices: { 'Bed Cover': 1 } }),
        403,
        'FORBIDDEN',
      );

      await expect(load(owner)).resolves.toEqual(list);
    });

    it('is an owner who was deactivated or signed out', async () => {
      const { shop, owner, list } = await setUp();
      const former = await context.signInStaff(shop, ['owner']);

      await context.prisma.membership.update({
        where: { id: former.membership.id },
        data: { active: false },
      });

      const change = { prices: { 'Bed Cover': 1 } };

      await expectRefusal(send(former, list, change), 403, 'FORBIDDEN');

      const signedOut = await context.signInStaff(shop, ['owner']);

      await context.prisma.session.update({
        where: { id: signedOut.sessionId },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });

      await signedOut.browser.get('/rates').expect(401);
      await expectRefusal(send(signedOut, list, change), 401, 'UNAUTHORIZED');
      await expect(load(owner)).resolves.toEqual(list);
    });

    it('is someone who signed in after the page was opened', async () => {
      const { shop, owner, list } = await setUp();
      const other = await context.signInStaff(shop, ['owner']);

      await expectRefusal(
        send(other, list, {
          membershipId: owner.membership.id,
          prices: { 'Bed Cover': 1 },
        }),
        409,
        'SESSION_CHANGED',
      );

      await expect(load(owner)).resolves.toEqual(list);
    });

    it('lost the owner role while waiting for another change', async () => {
      const { shop, owner, list } = await setUp();
      const { id: membershipId } = owner.membership;
      let refused: Promise<void> | undefined;

      await context.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`
          SELECT "id" FROM "shop" WHERE "id" = ${shop.shop.id}::uuid FOR UPDATE
        `;

        refused = expectRefusal(
          send(owner, list, { prices: { 'Bed Cover': 1 } }),
          403,
          'FORBIDDEN',
        );

        await waitForBlockedSave();
        await tx.membershipRole.deleteMany({ where: { membershipId } });
      });

      await refused;
      await expect(storedLists(shop.shop.id)).resolves.toEqual(FIRST_LIST);
    });

    /** Until a request of this app waits for the shop to be unlocked. */
    async function waitForBlockedSave() {
      for (let attempt = 0; attempt < 500; attempt += 1) {
        const [row] = await context.prisma.$queryRaw<{ count: bigint }[]>`
          SELECT count(*) FROM pg_stat_activity
          WHERE "application_name" = ${process.env.PGAPPNAME}
            AND "wait_event_type" = 'Lock'
        `;

        if (row && row.count > 0n) {
          return;
        }

        await new Promise((resolve) => setTimeout(resolve, 10));
      }

      throw new Error('The save never waited for the shop');
    }
  });

  describe('at the same moment', () => {
    it('saves exactly one of two different lists', async () => {
      const { shop, owner } = await setUp();
      const second = await context.signInStaff(shop, ['owner']);

      for (let round = 1; round <= 20; round += 1) {
        const list = await load(owner);

        const responses = await Promise.all([
          send(owner, list, { prices: { 'Bed Cover': 1000 + round } }),
          send(second, list, { prices: { 'Bed Cover': 2000 + round } }),
        ]);

        expect(responses.map(({ status }) => status).sort()).toEqual([
          201, 409,
        ]);
      }

      const lists = await storedLists(shop.shop.id);

      expect(lists.map(({ version }) => version)).toEqual(
        Array.from({ length: 21 }, (_, index) => index + 1),
      );
    });

    it('quotes an order from one list only', async () => {
      const { shop, owner } = await setUp();
      const staff = await context.signInStaff(shop);
      const outcomes = new Set<number>();

      for (let round = 1; round <= 20; round += 1) {
        const list = await load(owner);

        const sendOrder = () =>
          staff.browser.post('/tickets').send({
            ...exampleOrder(shop),
            membershipId: staff.membership.id,
            rateListVersion: list.version,
          });

        // Every price changes, so a mix of two lists can't have either total.
        const sendList = () =>
          send(owner, list, {
            prices: {
              'Cuci Setrika': 7000 + round,
              'Bed Cover': 25_000 + round,
              'Setrika Saja': 4000 + round,
            },
          });

        const [order] =
          round % 2 === 0
            ? await Promise.all([sendOrder(), sendList().expect(201)])
            : (
                await Promise.all([sendList().expect(201), sendOrder()])
              ).reverse();

        outcomes.add(order?.status ?? 0);

        if (order?.status === 201) {
          const { data } = order.body as { data: TicketBody };

          const oldTotal =
            3 * (priceOf(list, 'Cuci Setrika') ?? 0) +
            (priceOf(list, 'Bed Cover') ?? 0) +
            2 * (priceOf(list, 'Setrika Saja') ?? 0);

          expect(data.totalIdr).toBe(oldTotal);
        } else {
          expect(order?.body).toMatchObject({
            error: { code: 'RATES_CHANGED' },
          });
        }
      }

      expect([...outcomes].sort()).toEqual([201, 409]);
    });

    it('saves a repeated request once', async () => {
      const { shop, owner, list } = await setUp();

      const change = {
        actionId: randomUUID(),
        prices: { 'Bed Cover': 30_000 },
        newServices: [SPREI],
      };

      const [first, ...others] = await Promise.all(
        [1, 2, 3].map(() => set(owner, list, change)),
      );

      expect(others).toEqual([first, first]);

      expect(await storedLists(shop.shop.id)).toEqual([
        ...FIRST_LIST,
        { version: 2, _count: { rates: 4 } },
      ]);

      for (const different of [
        { prices: { 'Bed Cover': 30_001 } },
        { newServices: [] },
        { newServices: [{ ...SPREI, unit: 'kg' }] },
        { expectedVersion: 2 },
      ]) {
        await expectRefusal(
          send(owner, list, { ...change, ...different }),
          409,
          'ACTION_CONTENT_MISMATCH',
        );
      }

      // Another shop may use the same ID. It knows nothing of this one.
      const sibling = await setUp(shop.shop.providerId);

      const own = await set(sibling.owner, sibling.list, {
        actionId: change.actionId,
        prices: { 'Bed Cover': 1000 },
      });

      expect(priceOf(own, 'Bed Cover')).toBe(1000);

      // Still answered after a later change, with the prices as they are now.
      const latest = await set(owner, first ?? list, {
        prices: { 'Bed Cover': 35_000 },
      });

      await expect(set(owner, list, change)).resolves.toEqual(latest);
    });
  });

  describe('the database', () => {
    it('keeps the earlier list if a save fails halfway', async () => {
      const { shop, owner, list } = await setUp();
      const { providerId, id: shopId } = shop.shop;
      const failure = new Error('stopped halfway');

      const attempt = context.app
        .get<IRateRepository>(RATE_REPOSITORY)
        .runRateChange(async (change) => {
          await change.createRateList(
            { providerId, shopId },
            {
              version: 2,
              prices: [],
              newServices: [{ ...SPREI, unit: 'piece' }],
              membershipId: owner.membership.id,
              sessionId: owner.sessionId,
              actionId: randomUUID(),
              fingerprint: 'fingerprint',
            },
          );

          throw failure;
        });

      await expect(attempt).rejects.toBe(failure);
      await expect(load(owner)).resolves.toEqual(list);
      await expect(storedLists(shopId)).resolves.toEqual(FIRST_LIST);

      await expect(
        context.prisma.service.count({ where: { shopId } }),
      ).resolves.toBe(3);
    });

    it('refuses a list that says only partly who set it', async () => {
      const { shop, owner } = await setUp();

      await addRateList(context.prisma, shop, 2);

      await expect(
        context.prisma.rateList.updateMany({
          where: { shopId: shop.shop.id, version: 2 },
          data: { membershipId: owner.membership.id },
        }),
      ).rejects.toThrow('rate_list_author_check');
    });
  });
});
