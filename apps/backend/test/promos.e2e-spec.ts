import { randomUUID } from 'node:crypto';
import { addRateList } from '../scripts/trial-shop';
import { dayAt } from '../src/shared/calendar';
import {
  exampleOrder,
  useShopApp,
  type PromoBody,
  type Staff,
  type TicketBody,
} from './shop-fixtures';
import { ticketSteps } from './ticket-steps';

type OwnedPromoBody = PromoBody & {
  createdBy: string;
  endedAt: string | null;
  endedBy: string | null;
  state: 'running' | 'planned' | 'over';
};

const DAY_MS = 24 * 60 * 60_000;

/** On the calendar of the test shops. */
const today = (days = 0) =>
  dayAt(new Date(Date.now() + days * DAY_MS), 'Asia/Jakarta');

describe('Promos (e2e)', () => {
  const context = useShopApp();
  const { createShop, signInStaff, save } = context;
  const { pay } = ticketSteps(context);

  async function setUp() {
    const shop = await createShop();

    return {
      shop,
      owner: await signInStaff(shop, ['owner']),
      staff: await signInStaff(shop, ['counter']),
    };
  }

  function sendPromo(owner: Staff, terms: object = {}) {
    return owner.browser.post('/promos').send({
      actionId: randomUUID(),
      membershipId: owner.membership.id,
      name: 'Promo Januari',
      serviceIds: [],
      ...('amountIdr' in terms ? {} : { percent: 10 }),
      ...terms,
    });
  }

  async function create(owner: Staff, terms?: object): Promise<OwnedPromoBody> {
    const response = await sendPromo(owner, terms).expect(201);

    return (response.body as { data: OwnedPromoBody }).data;
  }

  const sendEnd = ({ browser, membership }: Staff, { id }: { id: string }) =>
    browser.post(`/promos/${id}/end`).send({ membershipId: membership.id });

  async function list({ browser, membership }: Staff) {
    const response = await browser
      .get('/promos')
      .query({ membershipId: membership.id })
      .expect(200);

    return (response.body as { data: OwnedPromoBody[] }).data;
  }

  const sendOrder = ({ browser, membership }: Staff, order: object) =>
    browser.post('/tickets').send({ membershipId: membership.id, ...order });

  async function reload(staff: Staff, { reference }: TicketBody) {
    const response = await staff.browser
      .get(`/tickets/by-reference/${reference}`)
      .expect(200);

    return (response.body as { data: TicketBody }).data;
  }

  const countTickets = (shopId: string) =>
    context.prisma.ticket.count({ where: { shopId } });

  it('A1, A2: gives the discount, and keeps it when the promo ends', async () => {
    const { shop, owner, staff } = await setUp();
    const promo = await create(owner);

    const saved = await save(staff, {
      ...exampleOrder(shop),
      promoId: promo.id,
    });

    expect(saved).toMatchObject({
      totalIdr: 48_600,
      discount: {
        amountIdr: 5400,
        promo: { id: promo.id, name: 'Promo Januari', percent: 10 },
      },
    });

    const response = await sendEnd(owner, promo).expect(200);

    expect(response.body).toMatchObject({
      data: { state: 'over', endedBy: 'Staff' },
    });

    await addRateList(context.prisma, shop, 2, { cuciSetrika: 9000 });
    expect(await reload(staff, saved)).toEqual(saved);

    const paid = await pay(staff, saved);

    expect(paid.payment?.amountIdr).toBe(48_600);
    expect(paid.totalIdr).toBe(48_600);
  });

  it('takes a payment at intake only for the total after the discount', async () => {
    const { shop, owner, staff } = await setUp();
    const { id: promoId } = await create(owner, { amountIdr: 4000 });
    const order = { ...exampleOrder(shop), promoId };

    await sendOrder(staff, {
      ...order,
      payment: { amountIdr: 54_000, method: 'cash' },
    }).expect(400);

    const saved = await save(staff, {
      ...order,
      payment: { amountIdr: 50_000, method: 'cash' },
    });

    expect(saved.payment?.amountIdr).toBe(50_000);
  });

  it('A3: refuses every promo that is not valid now', async () => {
    const { shop, owner, staff } = await setUp();
    const other = await setUp();
    const ended = await create(owner, { name: 'Ended' });
    const planned = await create(owner, { name: 'Soon', firstDay: today(1) });
    const over = await create(owner, { name: 'Over', lastDay: today() });

    await sendEnd(owner, ended).expect(200);

    await context.prisma.promo.update({
      where: { id: over.id },
      data: { lastDay: new Date(today(-1)) },
    });

    const elsewhere = await create(other.owner);

    for (const id of [
      ended.id,
      planned.id,
      over.id,
      elsewhere.id,
      randomUUID(),
    ]) {
      const response = await sendOrder(staff, {
        ...exampleOrder(shop),
        promoId: id,
      }).expect(409);

      expect(response.body).toMatchObject({
        error: { code: 'PROMO_NOT_VALID' },
      });
    }

    expect(await countTickets(shop.shop.id)).toBe(0);

    expect((await list(owner)).map(({ name, state }) => [name, state])).toEqual(
      [
        ['Soon', 'planned'],
        ['Over', 'over'],
        ['Ended', 'over'],
      ],
    );
  });

  it('A4: takes one promo, and no discount from staff', async () => {
    const { shop, owner, staff } = await setUp();
    const { id } = await create(owner);
    const second = await create(owner, { name: 'Second' });

    await sendOrder(staff, {
      ...exampleOrder(shop),
      promoId: [id, second.id],
    }).expect(400);

    expect(await countTickets(shop.shop.id)).toBe(0);

    // Unknown fields are left out, as in every other request.
    const cheaper = { discountIdr: 20_000, totalIdr: 10_000 };

    expect(
      await save(staff, { ...exampleOrder(shop), ...cheaper }),
    ).toMatchObject({ totalIdr: 54_000, discount: null });

    expect(
      await save(staff, { ...exampleOrder(shop), ...cheaper, promoId: id }),
    ).toMatchObject({ totalIdr: 48_600, discount: { amountIdr: 5400 } });
  });

  it("refuses a promo that the order doesn't fit", async () => {
    const { shop, owner, staff } = await setUp();
    const { id } = await create(owner, { minimumIdr: 54_001 });

    await sendOrder(staff, { ...exampleOrder(shop), promoId: id }).expect(400);
    expect(await countTickets(shop.shop.id)).toBe(0);
  });

  it('repeats an order with its promo after the promo ended', async () => {
    const { shop, owner, staff } = await setUp();
    const promo = await create(owner);
    const order = { ...exampleOrder(shop), promoId: promo.id };
    const saved = await save(staff, order);

    await sendEnd(owner, promo).expect(200);
    expect((await save(staff, order)).reference).toBe(saved.reference);

    const response = await sendOrder(staff, {
      ...order,
      promoId: undefined,
    }).expect(409);

    expect(response.body).toMatchObject({
      error: { code: 'ACTION_CONTENT_MISMATCH' },
    });
  });

  it('A7: works the discount out again in a correction', async () => {
    const { shop, owner, staff } = await setUp();
    const { id } = await create(owner, { minimumIdr: 50_000 });
    let ticket = await save(staff, { ...exampleOrder(shop), promoId: id });

    async function correct(washing: number) {
      const response = await owner.browser
        .post(`/tickets/${ticket.id}/correction`)
        .send({
          actionId: randomUUID(),
          membershipId: owner.membership.id,
          expectedRevision: ticket.revision,
          reason: 'Weighed again',
          customerName: ticket.customerName,
          promisedAt: ticket.promisedAt,
          lines: ticket.lines.map((line) => ({
            lineId: line.id,
            quantity: line.label === 'Cuci Setrika' ? washing : line.quantity,
          })),
        })
        .expect(200);

      ticket = (response.body as { data: TicketBody }).data;
    }

    // 1 kg instead of 3 makes it Rp40,000.
    await correct(100);

    expect(ticket).toMatchObject({
      totalIdr: 40_000,
      discount: { amountIdr: 0, promo: { id } },
      corrections: [
        {
          before: { totalIdr: 48_600, discountIdr: 5400 },
          after: { totalIdr: 40_000, discountIdr: 0 },
        },
      ],
    });

    await sendEnd(owner, { id }).expect(200);

    // 4 kg makes it Rp61,000, with the terms from intake.
    await correct(400);

    expect(ticket).toMatchObject({
      totalIdr: 54_900,
      discount: { amountIdr: 6100 },
      corrections: [
        {
          before: { totalIdr: 40_000, discountIdr: 0 },
          after: { totalIdr: 54_900, discountIdr: 6100 },
        },
        {},
      ],
    });
  });

  it('A8: lets only an owner of the shop see, create and end promos', async () => {
    const { shop, owner, staff } = await setUp();
    const other = await setUp();
    const processing = await signInStaff(shop, ['processing']);

    const onlyPassword = await signInStaff(
      shop,
      ['owner'],
      'password only elsewhere',
    );

    const remote = await signInStaff(shop, ['owner'], 'remote');
    const promo = await create(owner);

    for (const { browser, membership } of [staff, processing, onlyPassword]) {
      const membershipId = membership.id;

      await browser.get('/promos').query({ membershipId }).expect(403);
      await sendPromo({ ...staff, browser, membership }).expect(403);

      await browser
        .post(`/promos/${promo.id}/end`)
        .send({ membershipId })
        .expect(403);
    }

    await sendEnd(other.owner, promo).expect(404);
    expect(await list(other.owner)).toEqual([]);
    expect(await list(owner)).toMatchObject([{ state: 'running' }]);

    await create(remote, { name: 'From home' });
    await sendEnd(remote, promo).expect(200);

    await context.openBrowser().get('/promos').expect(401);

    expect(await list(owner)).toMatchObject([
      { name: 'From home', state: 'running' },
      { name: 'Promo Januari', state: 'over' },
    ]);
  });

  it('shows staff only what they can give now', async () => {
    const { shop, owner, staff } = await setUp();

    await create(owner, {
      name: 'Bed covers',
      serviceIds: [shop.serviceIds.bedCover],
    });

    await create(owner, { name: 'Soon', firstDay: today(1) });

    const response = await staff.browser.get('/rates/current').expect(200);

    const { promos } = (response.body as { data: { promos: PromoBody[] } })
      .data;

    expect(promos).toEqual([
      expect.objectContaining({
        name: 'Bed covers',
        services: [{ serviceId: shop.serviceIds.bedCover, label: 'Bed Cover' }],
      }),
    ]);
  });

  it('A9: creates a promo once, and no other with its name', async () => {
    const { owner } = await setUp();
    const actionId = randomUUID();
    const first = await create(owner, { actionId });

    expect((await create(owner, { actionId })).id).toBe(first.id);
    await sendPromo(owner, { actionId, percent: 20 }).expect(409);
    await sendPromo(owner, { name: ' promo  JANUARI ' }).expect(400);

    await sendEnd(owner, first).expect(200);

    const response = await sendEnd(owner, first).expect(200);
    const again = await create(owner);

    expect(response.body).toMatchObject({ data: { state: 'over' } });
    expect(again.id).not.toBe(first.id);
  });

  it('refuses terms that make no sense', async () => {
    const { owner } = await setUp();
    const other = await setUp();

    for (const terms of [
      { percent: undefined },
      { percent: 10, amountIdr: 1000 },
      { percent: 0 },
      { percent: 101 },
      { percent: 12.5 },
      { amountIdr: 0 },
      { amountIdr: 10_000_001 },
      { minimumIdr: 0 },
      { name: ' ' },
      { name: 'a'.repeat(61) },
      { firstDay: today(2), lastDay: today(1) },
      { lastDay: today(-1) },
      { lastDay: '2026-02-30' },
      { serviceIds: [other.shop.serviceIds.bedCover] },
      { serviceIds: [randomUUID()] },
    ]) {
      await sendPromo(owner, terms).expect(400);
    }

    expect(await list(owner)).toEqual([]);
  });

  it('A10: saves an order before the end of its promo, or not at all', async () => {
    const { shop, owner, staff } = await setUp();

    for (let round = 0; round < 5; round += 1) {
      const promo = await create(owner);
      const before = await countTickets(shop.shop.id);

      const [ordered, ended] = await Promise.all([
        sendOrder(staff, { ...exampleOrder(shop), promoId: promo.id }),
        sendEnd(owner, promo),
      ]);

      expect(ended.status).toBe(200);
      expect([201, 409]).toContain(ordered.status);

      expect(await countTickets(shop.shop.id)).toBe(
        before + (ordered.status === 201 ? 1 : 0),
      );
    }
  });
});
