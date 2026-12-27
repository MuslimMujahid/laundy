import { randomUUID } from 'node:crypto';
import type { TrialShop } from '../scripts/trial-shop';
import { exampleOrder, useShopApp, type Staff } from './shop-fixtures';

type CustomerBody = {
  name: string;
  phone: string | null;
  whatsappUpdates: boolean;
  lastOrderAt: string;
};

describe('Returning customers (e2e)', () => {
  const context = useShopApp();
  const { createShop, signInStaff, save } = context;

  let shop: TrialShop;
  let staff: Staff;

  beforeEach(async () => {
    shop = await createShop();
    staff = await signInStaff(shop);
  });

  const order = (customerName: string, customerPhone?: string, more = {}) =>
    save(staff, {
      ...exampleOrder(shop),
      actionId: randomUUID(),
      customerName,
      customerPhone,
      ...more,
    });

  const sendSearch = (
    { browser, membership }: Staff,
    query: string,
    membershipId = membership.id,
  ) => browser.post('/customers/search').send({ membershipId, query });

  async function search(query: string): Promise<CustomerBody[]> {
    const response = await sendSearch(staff, query).expect(200);

    return (response.body as { data: CustomerBody[] }).data;
  }

  const namesOf = (customers: CustomerBody[]) =>
    customers.map(({ name, phone }) => `${name} ${phone}`);

  it('knows a customer from the last order, however it was written', async () => {
    await order('ayu lestari', '0812 3456 7890', { whatsappUpdates: true });

    const { reference } = await order('Ayu Lestari', '+62 812-3456-7890');

    const { intakeAt } = await context.prisma.ticket.findFirstOrThrow({
      where: { shopId: shop.shop.id, reference },
    });

    const ayu = {
      name: 'Ayu Lestari',
      phone: '+62 812-3456-7890',
      whatsappUpdates: false,
      delivery: null,
      lastOrderAt: intakeAt.toISOString(),
    };

    for (const query of ['ay', 'LESTARI', '3456', '+62812', '0812 3']) {
      await expect(search(query)).resolves.toEqual([ayu]);
    }

    await expect(search('0813')).resolves.toEqual([]);
  });

  it('keeps namesakes and families apart, also without a number', async () => {
    await order('Budi', '0811 1111 1111');
    await order('Budi', '0822 2222 2222');
    await order('Budi');
    await order('budi');
    await order('Citra', '0811 1111 1111');

    expect(namesOf(await search('budi'))).toEqual([
      'budi null',
      'Budi 0822 2222 2222',
      'Budi 0811 1111 1111',
    ]);

    expect(namesOf(await search('0811'))).toEqual([
      'Citra 0811 1111 1111',
      'Budi 0811 1111 1111',
    ]);
  });

  it('gives the five that were here last', async () => {
    for (const digit of [1, 2, 3, 4, 5, 6]) {
      await order('Dewi', `0812 0000 000${digit}`);
    }

    expect(namesOf(await search('dewi'))).toEqual(
      [6, 5, 4, 3, 2].map((digit) => `Dewi 0812 0000 000${digit}`),
    );
  });

  it('reads wildcards as text', async () => {
    await order('Eka', '0812 0000 0001');
    await order('100% Katun', '0812 0000 0002');

    await expect(search('__')).resolves.toEqual([]);
    await expect(search('%%')).resolves.toEqual([]);

    expect(namesOf(await search('0% k'))).toEqual([
      '100% Katun 0812 0000 0002',
    ]);
  });

  it("doesn't know the customers of another shop", async () => {
    await order('Fajar', '0812 0000 0001');

    const stranger = await signInStaff(await createShop());

    // From the same provider, but the shop is another.
    const neighbour = await signInStaff(await createShop(shop.shop.providerId));

    for (const other of [stranger, neighbour]) {
      await sendSearch(other, 'fajar').expect(200, { data: [] });
    }
  });

  it('is only for counter staff at the shop', async () => {
    const refused = [
      await signInStaff(shop, ['processing']),
      await signInStaff(shop, ['owner']),
      await signInStaff(shop, ['owner'], 'remote'),
      await signInStaff(shop, ['counter'], 'password only elsewhere'),
    ];

    for (const other of refused) {
      await sendSearch(other, 'ayu').expect(403);
    }

    await context
      .openBrowser()
      .post('/customers/search')
      .send({ membershipId: staff.membership.id, query: 'ayu' })
      .expect(401);
  });

  it('refuses the page of someone else, and a query that is too short', async () => {
    const colleague = await signInStaff(shop);

    await sendSearch(staff, 'ayu', colleague.membership.id)
      .expect(409)
      .expect(({ body }) =>
        expect(body).toMatchObject({ error: { code: 'SESSION_CHANGED' } }),
      );

    await sendSearch(staff, 'a').expect(400);
  });
});
