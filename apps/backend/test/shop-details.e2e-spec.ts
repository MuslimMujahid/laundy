import { randomUUID } from 'node:crypto';
import {
  SHOP_DETAILS_REPOSITORY,
  type IShopDetailsRepository,
} from '../src/database/interfaces';
import { useShopApp, type Staff } from './shop-fixtures';

type Details = {
  version: number;
  address: string | null;
  phone: string | null;
  terms: string | null;
  setAt: string | null;
  staffName: string | null;
};

const TEXTS = {
  address: 'Jl. Melati No. 5\nSleman, Yogyakarta',
  phone: 'WA 0812 0000 0099 / (0274) 555 123',
  terms: 'Cucian diambil paling lambat 30 hari.\n\nKlaim dalam 24 jam.',
};

const NOTHING: Details = {
  version: 0,
  address: null,
  phone: null,
  terms: null,
  setAt: null,
  staffName: null,
};

describe('Shop details (e2e)', () => {
  const context = useShopApp();

  async function setUp(providerId?: string) {
    const shop = await context.createShop(providerId);

    return { shop, owner: await context.signInStaff(shop, ['owner']) };
  }

  async function load({ browser }: Staff): Promise<Details> {
    const response = await browser.get('/shop-details').expect(200);

    return (response.body as { data: Details }).data;
  }

  const send = (owner: Staff, changes: Record<string, unknown>) =>
    owner.browser.post('/shop-details').send({
      actionId: randomUUID(),
      membershipId: owner.membership.id,
      expectedVersion: 0,
      ...changes,
    });

  async function set(owner: Staff, changes: Record<string, unknown>) {
    const response = await send(owner, changes).expect(201);

    return (response.body as { data: Details }).data;
  }

  async function expectRefusal(
    request: ReturnType<typeof send>,
    status: number,
    code: string,
  ) {
    const response = await request.expect(status);

    expect(response.body).toMatchObject({ error: { code } });
  }

  const stored = (shopId: string) =>
    context.prisma.shopDetails.findMany({
      where: { shopId },
      orderBy: { version: 'asc' },
      select: { version: true, address: true, phone: true, terms: true },
    });

  describe('a change by the owner', () => {
    it('019 A1: is what the shop shows from then on', async () => {
      const { owner } = await setUp();

      await expect(load(owner)).resolves.toEqual(NOTHING);

      const startedAt = Date.now();
      const saved = await set(owner, TEXTS);

      expect(saved).toMatchObject({ version: 1, staffName: 'Staff', ...TEXTS });
      expect(Date.parse(saved.setAt ?? '')).toBeGreaterThanOrEqual(startedAt);
      await expect(load(owner)).resolves.toEqual(saved);
    });

    it('019 A2: can empty a text, and keeps what was there', async () => {
      const { shop, owner } = await setUp();

      await set(owner, TEXTS);

      const { phone, terms } = TEXTS;

      const saved = await set(owner, {
        expectedVersion: 1,
        address: ' \n ',
        phone,
        terms,
      });

      expect(saved).toMatchObject({ version: 2, address: null, phone, terms });

      await expect(stored(shop.shop.id)).resolves.toEqual([
        { version: 1, ...TEXTS },
        { version: 2, address: null, phone, terms },
      ]);
    });

    it('019 A3: is saved without extra spaces and empty lines', async () => {
      const { owner } = await setUp();

      const saved = await set(owner, {
        address: '\n  Jl.  Melati \r\n Sleman\t5  \n',
        phone: ' 0812  0000 0099 ',
        terms: 'Satu\r\r\r\rDua\n\nTiga',
      });

      expect(saved).toMatchObject({
        address: 'Jl. Melati\nSleman 5',
        phone: '0812 0000 0099',
        terms: 'Satu\n\nDua\n\nTiga',
      });
    });

    it('takes texts as long as they may be', async () => {
      const { owner } = await setUp();

      const texts = {
        address: ['x'.repeat(194), 'b', 'c', 'd'].join('\n'),
        phone: '1'.repeat(60),
        terms: ['x'.repeat(962), ...Array<string>(19).fill('y')].join('\n'),
      };

      expect(texts.address).toHaveLength(200);
      expect(texts.terms).toHaveLength(1000);
      await expect(set(owner, texts)).resolves.toMatchObject(texts);
    });

    it('is possible for a remote owner', async () => {
      const { shop } = await setUp();
      const owner = await context.signInStaff(shop, ['owner'], 'remote');

      await expect(set(owner, TEXTS)).resolves.toMatchObject(TEXTS);
    });
  });

  describe('019 A4: a text that is refused', () => {
    it.each<[string, Record<string, unknown>]>([
      ['is an address too long', { address: 'x'.repeat(201) }],
      ['is an address of 5 lines', { address: 'a\nb\nc\nd\ne' }],
      ['is a phone number too long', { phone: '1'.repeat(61) }],
      ['is a phone number without digits', { phone: 'WhatsApp' }],
      ['is a phone number of 2 lines', { phone: '0812 0000\n0813 0000' }],
      ['is too many terms', { terms: 'x'.repeat(1001) }],
      ['is terms of 21 lines', { terms: Array(21).fill('x').join('\n') }],
      ['has a character that cannot be stored', { address: 'Jl.\0 5' }],
      ['is a number', { phone: 81_200_000 }],
      ['is the same as before', {}],
    ])('%s', async (_, change) => {
      const { shop, owner } = await setUp();

      await expectRefusal(send(owner, change), 400, 'BAD_REQUEST');
      await expect(stored(shop.shop.id)).resolves.toEqual([]);
    });

    it('is the same as before, once something is filled in', async () => {
      const { owner } = await setUp();
      const saved = await set(owner, TEXTS);

      await expectRefusal(
        send(owner, { expectedVersion: 1, ...TEXTS }),
        400,
        'BAD_REQUEST',
      );

      await expect(load(owner)).resolves.toEqual(saved);
    });
  });

  describe('who may do what', () => {
    it.each(['counter', 'processing'] as const)(
      '019 A5: %s staff read, and change nothing',
      async (role) => {
        const { shop, owner } = await setUp();
        const saved = await set(owner, TEXTS);
        const staff = await context.signInStaff(shop, [role]);

        await expect(load(staff)).resolves.toEqual(saved);

        await expectRefusal(
          send(staff, { expectedVersion: 1, address: 'Elsewhere' }),
          403,
          'FORBIDDEN',
        );

        await expect(load(owner)).resolves.toEqual(saved);
      },
    );

    it('019 A6: an owner only reaches their own shop', async () => {
      const own = await setUp();
      const sibling = await setUp(own.shop.shop.providerId);

      await set(own.owner, TEXTS);

      await expect(load(sibling.owner)).resolves.toEqual(NOTHING);
      await set(sibling.owner, { address: 'Jl. Mawar 1' });

      await expect(load(own.owner)).resolves.toMatchObject(TEXTS);
      await expect(stored(own.shop.shop.id)).resolves.toHaveLength(1);
    });

    it('019 A7: nobody without access reads or changes them', async () => {
      const { shop, owner } = await setUp();
      const saved = await set(owner, TEXTS);
      const change = { expectedVersion: 1, address: 'Elsewhere' };

      const elsewhere = await context.signInStaff(
        shop,
        ['owner'],
        'password only elsewhere',
      );

      const former = await context.signInStaff(shop, ['owner']);

      await context.prisma.membership.update({
        where: { id: former.membership.id },
        data: { active: false },
      });

      for (const { browser, ...staff } of [elsewhere, former]) {
        await browser.get('/shop-details').expect(403);

        await expectRefusal(
          send({ browser, ...staff }, change),
          403,
          'FORBIDDEN',
        );
      }

      const signedOut = await context.signInStaff(shop, ['owner']);

      await context.prisma.session.update({
        where: { id: signedOut.sessionId },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });

      await signedOut.browser.get('/shop-details').expect(401);
      await expectRefusal(send(signedOut, change), 401, 'UNAUTHORIZED');
      await expect(load(owner)).resolves.toEqual(saved);
    });

    it('is refused for someone who signed in after the page opened', async () => {
      const { shop, owner } = await setUp();
      const other = await context.signInStaff(shop, ['owner']);

      await expectRefusal(
        send(other, { membershipId: owner.membership.id, ...TEXTS }),
        409,
        'SESSION_CHANGED',
      );

      await expect(load(owner)).resolves.toEqual(NOTHING);
    });
  });

  describe('019 A8: the same request again', () => {
    it('counts once, also at the same time', async () => {
      const { shop, owner } = await setUp();
      const request = { actionId: randomUUID(), ...TEXTS };

      const [first, second] = await Promise.all([
        set(owner, request),
        set(owner, request),
      ]);

      expect(second).toEqual(first);
      await expect(set(owner, request)).resolves.toEqual(first);
      await expect(stored(shop.shop.id)).resolves.toHaveLength(1);
    });

    it('is refused with other content', async () => {
      const { owner } = await setUp();
      const actionId = randomUUID();
      const saved = await set(owner, { actionId, ...TEXTS });

      await expectRefusal(
        send(owner, { actionId, ...TEXTS, terms: 'Other terms' }),
        409,
        'ACTION_CONTENT_MISMATCH',
      );

      await expect(load(owner)).resolves.toEqual(saved);
    });
  });

  it('019 A9: a change based on older texts is refused', async () => {
    const { shop, owner } = await setUp();
    const other = await context.signInStaff(shop, ['owner']);

    const outcomes = await Promise.all([
      send(owner, TEXTS),
      send(other, { address: 'Jl. Mawar 1' }),
    ]);

    expect(outcomes.map(({ status }) => status).sort()).toEqual([201, 409]);

    expect(outcomes.find(({ status }) => status === 409)?.body).toMatchObject({
      error: { code: 'DETAILS_CHANGED' },
    });

    await expect(stored(shop.shop.id)).resolves.toHaveLength(1);
  });

  it('saves nothing if the change fails halfway', async () => {
    const { shop, owner } = await setUp();

    const repository = context.app.get<IShopDetailsRepository>(
      SHOP_DETAILS_REPOSITORY,
      { strict: false },
    );

    const failing = repository.runDetailsChange(async (change) => {
      await change.createDetails(
        { providerId: shop.shop.providerId, shopId: shop.shop.id },
        {
          ...TEXTS,
          version: 1,
          membershipId: owner.membership.id,
          sessionId: owner.sessionId,
          actionId: randomUUID(),
          fingerprint: 'x',
        },
      );

      throw new Error('Halfway');
    });

    await expect(failing).rejects.toThrow('Halfway');
    await expect(load(owner)).resolves.toEqual(NOTHING);
  });
});
