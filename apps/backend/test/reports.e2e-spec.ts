import { randomUUID } from 'node:crypto';
import type { StaffRole } from '../src/generated/prisma/client';
import { deliverySteps, FREE, NEAR } from './delivery-steps';
import {
  exampleOrder,
  useShopApp,
  type SignInPlace,
  type Staff,
  type TicketBody,
} from './shop-fixtures';
import { insertTickets } from './ticket-rows';
import { ticketSteps, type OpenedShop } from './ticket-steps';

type Money = { count: number; amountIdr: number };

type Flow = { received: Money; refunded: Money };

type Orders = { count: number; valueIdr: number };

type ReportBody = {
  today: string;
  from: string;
  to: string;
  previous: { from: string; to: string };
  money: Flow & {
    previous: Flow;
    methods: (Flow & { method: string | null })[];
    days: (Flow & { day: string })[];
  };
  orders: Orders & {
    previous: Orders;
    cancelled: Orders;
    services: {
      label: string;
      count: number;
      quantity: number;
      amountIdr: number;
    }[];
    discounts: Money & { promos: (Money & { name: string })[] };
    fees: Money & { names: (Money & { name: string })[] };
  };
  unpaid: {
    total: Orders;
    ready: Orders;
    ages: Record<'upTo7' | 'upTo30' | 'older', Orders>;
    tickets: { reference: string; ageDays: number; isReady: boolean }[];
  };
  promises: Record<
    'inTime' | 'late' | 'open' | 'unknown' | 'changed',
    number
  > & {
    averageLateMs: number | null;
    tickets: { reference: string; readyAt: string | null }[];
  };
  deliveries: Record<'inTime' | 'late' | 'open' | 'unknown', number> & {
    tickets: { reference: string; deliveredAt: string | null }[];
  };
  notes: {
    count: number;
    staff: Record<string, unknown>[];
    items: { kind: string; reference: string; reason: string | null }[];
  };
};

/** The example order of PRD section 4. */
const PRICE = 54_000;

const NONE: Money = { count: 0, amountIdr: 0 };

const DAY_MS = 24 * 60 * 60_000;

describe('Owner reports (e2e)', () => {
  const context = useShopApp();
  const { signInStaff, createShop, save } = context;
  const { openShop, pay, finishDirectly } = ticketSteps(context);

  const { openDeliveryShop, orderTo, changeDelivery, depart, endTrip } =
    deliverySteps(context);

  const ask = ({ browser, membership }: Staff, query: object = {}) =>
    browser.get('/reports').query({ membershipId: membership.id, ...query });

  async function openReport(owner: Staff, query?: object): Promise<ReportBody> {
    const response = await ask(owner, query).expect(200);

    return (response.body as { data: ReportBody }).data;
  }

  async function takeIn({ shop, staff }: OpenedShop, intakeAt: string) {
    const ticket = await save(staff, exampleOrder(shop));

    await context.prisma.ticket.update({
      where: { id: ticket.id },
      data: { intakeAt },
    });

    return ticket;
  }

  async function payAt(staff: Staff, ticket: TicketBody, at: string) {
    await pay(staff, ticket);
    await moveAction(ticket, 'ticket.pay', at);
  }

  async function moveAction({ id }: TicketBody, kind: string, at: string) {
    await context.prisma.action.updateMany({
      where: { ticketId: id, kind },
      data: { createdAt: at },
    });
  }

  async function cancel(
    { browser, membership }: Staff,
    { id }: TicketBody,
    refundMethod?: 'cash' | 'transfer',
  ) {
    await browser
      .post(`/tickets/${id}/cancellation`)
      .send({
        actionId: randomUUID(),
        membershipId: membership.id,
        expectedRevision: 1,
        reason: 'Ibu Sari changed her mind',
        refundMethod,
      })
      .expect(200);
  }

  it('A1: keeps the money and the orders of two months apart', async () => {
    const opened = await openShop();
    const { shop, staff } = opened;
    const owner = await signInStaff(shop, ['owner'], 'remote');

    const paidLater = await takeIn(opened, '2026-01-10T03:00:00.000Z');
    const cancelled = await takeIn(opened, '2026-01-20T03:00:00.000Z');

    await takeIn(opened, '2026-01-25T03:00:00.000Z');
    const february = await takeIn(opened, '2026-02-03T03:00:00.000Z');

    await payAt(staff, cancelled, '2026-01-20T04:00:00.000Z');
    await payAt(staff, paidLater, '2026-02-05T04:00:00.000Z');
    await payAt(staff, february, '2026-02-05T05:00:00.000Z');
    await cancel(staff, cancelled, 'transfer');
    await moveAction(cancelled, 'ticket.cancel', '2026-02-06T04:00:00.000Z');

    const january = await openReport(owner, { day: '2026-01-15' });

    expect(january).toMatchObject({
      from: '2026-01-01',
      to: '2026-01-31',
      previous: { from: '2025-12-01', to: '2025-12-31' },
    });

    expect(january.money).toEqual({
      received: { count: 1, amountIdr: PRICE },
      refunded: NONE,
      previous: { received: NONE, refunded: NONE },
      methods: [
        {
          method: 'cash',
          received: { count: 1, amountIdr: PRICE },
          refunded: NONE,
        },
      ],
      days: [
        {
          day: '2026-01-20',
          received: { count: 1, amountIdr: PRICE },
          refunded: NONE,
        },
      ],
    });

    // Cancelled in February, so January has two orders left.
    expect(january.orders).toMatchObject({
      count: 2,
      valueIdr: 2 * PRICE,
      previous: { count: 0, valueIdr: 0 },
      cancelled: { count: 1, valueIdr: PRICE },
    });

    expect(
      january.orders.services.map(({ label, count, quantity, amountIdr }) => [
        label,
        count,
        quantity,
        amountIdr,
      ]),
    ).toEqual([
      ['Bed Cover', 2, 2, 50_000],
      ['Cuci Setrika', 2, 600, 42_000],
      ['Setrika Saja', 2, 400, 16_000],
    ]);

    const { money, orders, unpaid } = await openReport(owner, {
      day: '2026-02-28',
    });

    expect(money).toMatchObject({
      received: { count: 2, amountIdr: 2 * PRICE },
      refunded: { count: 1, amountIdr: PRICE },
      previous: { received: { count: 1, amountIdr: PRICE }, refunded: NONE },
      methods: [
        { method: 'cash', refunded: NONE },
        {
          method: 'transfer',
          received: NONE,
          refunded: { count: 1, amountIdr: PRICE },
        },
      ],
    });

    expect(money.days.map(({ day }) => day)).toEqual([
      '2026-02-05',
      '2026-02-06',
    ]);

    expect(orders).toMatchObject({
      count: 1,
      valueIdr: PRICE,
      previous: { count: 2, valueIdr: 2 * PRICE },
    });

    expect(unpaid.total).toEqual({ count: 1, valueIdr: PRICE });
  });

  it('A2: puts midnight payments on their own day, as the daily payments do', async () => {
    for (const [timeZone, midnight] of [
      ['Asia/Jakarta', '2026-01-04T17:00:00.000Z'],
      ['Asia/Jayapura', '2026-01-04T15:00:00.000Z'],
    ] as const) {
      const opened = await openShop();

      await context.prisma.shop.update({
        where: { id: opened.shop.shop.id },
        data: { timeZone },
      });

      const owner = await signInStaff(opened.shop, ['owner']);

      const times = [
        new Date(Date.parse(midnight) - 1).toISOString(),
        midnight,
        // Still 5 January at the shop.
        new Date(Date.parse(midnight) + DAY_MS - 1).toISOString(),
      ];

      for (const at of times) {
        await payAt(
          opened.staff,
          await save(opened.staff, exampleOrder(opened.shop)),
          at,
        );
      }

      const { money } = await openReport(owner, { day: '2026-01-31' });

      expect(
        money.days.map(({ day, received }) => [day, received.count]),
      ).toEqual([
        ['2026-01-04', 1],
        ['2026-01-05', 2],
      ]);

      expect(money.received).toEqual({ count: 3, amountIdr: 3 * PRICE });

      for (const { day, received } of money.days) {
        const response = await owner.browser
          .get('/payments/daily')
          .query({ membershipId: owner.membership.id, day })
          .expect(200);

        const oneDay = await openReport(owner, { period: 'day', day });

        expect(response.body).toMatchObject({ data: { total: received } });
        expect(oneDay.money.received).toEqual(received);
      }
    }
  });

  it('A3, A4: tells which promises were kept', async () => {
    const shop = await createShop();
    const owner = await signInStaff(shop, ['owner']);
    const promisedAt = '2026-01-10T07:00:00.000Z';

    await insertTickets(context.prisma, shop, [
      { reference: 'T-1', promisedAt, readyAt: promisedAt },
      { reference: 'T-2', promisedAt, readyAt: '2026-01-10T07:00:00.001Z' },
      { reference: 'T-3', promisedAt },
      { reference: 'T-4', promisedAt, readyAt: '2026-01-10T06:00:00.000Z' },
      { reference: 'T-5', promisedAt },
      { reference: 'T-6', promisedAt, readyAt: '2026-01-12T07:00:00.000Z' },
      // Due next month.
      { reference: 'T-7', promisedAt: '2026-02-01T07:00:00.000Z' },
    ]);

    const scope = { providerId: shop.shop.providerId, shopId: shop.shop.id };

    const act = async (reference: string, kind: string, createdAt: string) => {
      const { id: ticketId } = await context.prisma.ticket.findFirstOrThrow({
        where: { ...scope, reference },
      });

      const ids = { ...scope, ticketId, actionId: randomUUID() };

      await context.prisma.action.create({
        data: {
          ...ids,
          kind,
          createdAt,
          fingerprint: 'test',
          membershipId: owner.membership.id,
          sessionId: 'test',
        },
      });

      return ids;
    };

    await context.prisma.correction.create({
      data: {
        ...(await act('T-4', 'ticket.correct', '2026-01-08T07:00:00.000Z')),
        revision: 2,
        reason: 'More laundry',
        customerNameBefore: 'Ibu Sari',
        customerNameAfter: 'Ibu Sari',
        promisedAtBefore: '2026-01-09T07:00:00.000Z',
        promisedAtAfter: promisedAt,
        totalIdrBefore: 32_000,
        totalIdrAfter: 32_000,
      },
    });

    await context.prisma.ticket.updateMany({
      where: { ...scope, reference: 'T-5' },
      data: { cancelledAt: '2026-01-11T07:00:00.000Z' },
    });

    // What a check of an order that had been handed over leaves behind.
    const recovery = await context.prisma.recovery.create({
      data: {
        ...scope,
        recordsUntil: '2026-01-09T00:00:00.000Z',
        startedAt: '2026-01-11T00:00:00.000Z',
      },
    });

    await context.prisma.ticketCheck.create({
      data: {
        ...(await act('T-6', 'ticket.check', '2026-01-12T07:00:00.000Z')),
        recoveryId: recovery.id,
        result: 'handed_over',
      },
    });

    const { promises } = await openReport(owner, { day: '2026-01-01' });

    expect(promises).toMatchObject({
      inTime: 2,
      late: 2,
      open: 0,
      unknown: 1,
      changed: 1,
      averageLateMs: 1,
    });

    // The one that still isn't finished is the latest.
    expect(promises.tickets.map(({ reference }) => reference)).toEqual([
      'T-3',
      'T-2',
    ]);

    await insertTickets(context.prisma, shop, [
      { reference: 'T-8', promisedAt: '2099-01-10T07:00:00.000Z' },
    ]);

    const later = await openReport(owner, { day: '2099-01-01' });

    expect(later.promises).toMatchObject({ inTime: 0, late: 0, open: 1 });
  });

  it('A5: sorts what is unpaid by its age, whatever the period', async () => {
    const shop = await createShop();
    const owner = await signInStaff(shop, ['owner']);

    const daysAgo = (days: number) =>
      new Date(Date.now() - days * DAY_MS).toISOString();

    await insertTickets(
      context.prisma,
      shop,
      [7, 8, 30, 31].map((days) => ({
        reference: `T-${days}`,
        intakeAt: daysAgo(days),
        ...(days === 8 ? { readyAt: daysAgo(1) } : {}),
      })),
    );

    const { unpaid } = await openReport(owner, { day: '2026-01-01' });

    expect(unpaid).toMatchObject({
      total: { count: 4, valueIdr: 4 * 32_000 },
      ready: { count: 1, valueIdr: 32_000 },
      ages: {
        upTo7: { count: 1 },
        upTo30: { count: 2 },
        older: { count: 1, valueIdr: 32_000 },
      },
    });

    expect(
      unpaid.tickets.map(({ reference, ageDays, isReady }) => [
        reference,
        ageDays,
        isReady,
      ]),
    ).toEqual([
      ['T-31', 31, false],
      ['T-30', 30, false],
      ['T-8', 8, true],
      ['T-7', 7, false],
    ]);
  });

  it('A6: names what to look into, with reasons only at the shop', async () => {
    const opened = await openShop();
    const { shop, staff } = opened;
    const owner = await signInStaff(shop, ['owner']);
    const colleague = await signInStaff(shop);

    const free = await save(staff, exampleOrder(shop));
    const paid = await save(staff, exampleOrder(shop));
    const corrected = await save(staff, exampleOrder(shop));

    await cancel(staff, free);

    await pay(colleague, paid, {
      method: 'qris',
      missingPhotoReason: 'Pak Budi was in a hurry',
    });

    await cancel(staff, paid, 'cash');

    await owner.browser
      .post(`/tickets/${corrected.id}/correction`)
      .send({
        actionId: randomUUID(),
        membershipId: owner.membership.id,
        expectedRevision: 1,
        reason: 'Weighed again',
        customerName: corrected.customerName,
        promisedAt: corrected.promisedAt,
        lines: corrected.lines.map(({ id, label, quantity }) => ({
          lineId: id,
          quantity: label === 'Cuci Setrika' ? 400 : quantity,
        })),
      })
      .expect(200);

    const { notes, today } = await openReport(owner);

    expect(notes.count).toBe(4);

    expect(notes.items).toMatchObject([
      {
        kind: 'correction',
        reference: corrected.reference,
        beforeIdr: PRICE,
        amountIdr: PRICE + 7000,
        reason: 'Weighed again',
        membershipId: owner.membership.id,
      },
      { kind: 'cancellation', reference: paid.reference, amountIdr: PRICE },
      {
        kind: 'missing_photo',
        reference: paid.reference,
        amountIdr: PRICE,
        reason: 'Pak Budi was in a hurry',
        membershipId: colleague.membership.id,
      },
      { kind: 'cancellation', reference: free.reference, amountIdr: null },
    ]);

    expect(notes.staff).toHaveLength(3);

    expect(notes.staff).toEqual(
      expect.arrayContaining([
        {
          membershipId: staff.membership.id,
          staffName: 'Staff',
          cancellations: 2,
          refundedIdr: PRICE,
          corrections: 0,
          missingPhotos: 0,
          discounts: 0,
          discountIdr: 0,
          deliveries: 0,
        },
        {
          membershipId: colleague.membership.id,
          staffName: 'Staff',
          cancellations: 0,
          refundedIdr: 0,
          corrections: 0,
          missingPhotos: 1,
          discounts: 0,
          discountIdr: 0,
          deliveries: 0,
        },
      ]),
    );

    const elsewhere = await openReport(
      await signInStaff(shop, ['owner'], 'remote'),
      { period: 'day', day: today },
    );

    expect(elsewhere.notes.items.map(({ reason }) => reason)).toEqual([
      null,
      null,
      null,
      null,
    ]);

    expect(JSON.stringify(elsewhere)).not.toMatch(/Sari|Budi/);
  });

  it('A7: is only for the owner', async () => {
    const opened = await openShop();
    const { shop } = opened;

    await finishDirectly(await save(opened.staff, exampleOrder(shop)), []);

    for (const [roles, place, status] of [
      [['owner'], 'shop', 200],
      [['owner'], 'remote', 200],
      [['counter'], 'shop', 403],
      [['processing'], 'shop', 403],
      [['owner'], 'password only elsewhere', 403],
    ] satisfies [StaffRole[], SignInPlace, number][]) {
      const person = await signInStaff(shop, roles, place);

      expect([roles, place, (await ask(person)).status]).toEqual([
        roles,
        place,
        status,
      ]);
    }

    const neighbour = await signInStaff(
      await createShop(shop.shop.providerId),
      ['owner'],
    );

    await expect(openReport(neighbour)).resolves.toMatchObject({
      money: { received: NONE, days: [] },
      orders: { count: 0, services: [] },
      unpaid: { total: { count: 0 }, tickets: [] },
      promises: { late: 0, averageLateMs: null },
      notes: { count: 0, items: [] },
    });

    await ask(neighbour, { membershipId: randomUUID() }).expect(409);
    await context.openBrowser().get('/reports').expect(401);
  });

  it('024 A11: keeps discounts apart, for each promo and staff member', async () => {
    const opened = await openShop();
    const { shop, staff } = opened;
    const owner = await signInStaff(shop, ['owner']);
    const colleague = await signInStaff(shop);

    const createPromo = async (name: string, amountIdr: number) => {
      const { id } = await context.prisma.promo.create({
        data: {
          providerId: shop.shop.providerId,
          shopId: shop.shop.id,
          name,
          amountIdr,
          actionId: randomUUID(),
          createdById: owner.membership.id,
          createdSessionId: 'test',
          fingerprint: 'test',
        },
      });

      return id;
    };

    const january = await createPromo('Promo Januari', 5400);
    const opening = await createPromo('Opening', 10_000);

    const order = (promoId?: string) => ({ ...exampleOrder(shop), promoId });

    const first = await save(staff, order(january));

    await save(staff, order());
    await save(colleague, order(january));
    await save(colleague, order(opening));
    await cancel(staff, await save(staff, order(opening)));

    const { orders, notes } = await openReport(owner);

    expect(orders).toMatchObject({
      count: 4,
      valueIdr: 4 * PRICE - 20_800,
      cancelled: { count: 1, valueIdr: PRICE - 10_000 },
      discounts: {
        count: 3,
        amountIdr: 20_800,
        promos: [
          { name: 'Promo Januari', count: 2, amountIdr: 10_800 },
          { name: 'Opening', count: 1, amountIdr: 10_000 },
        ],
      },
    });

    expect(
      orders.services.reduce((sum, { amountIdr }) => sum + amountIdr, 0) -
        orders.discounts.amountIdr,
    ).toBe(orders.valueIdr);

    expect(notes.count).toBe(4);

    expect(notes.items.filter(({ kind }) => kind === 'discount')).toMatchObject(
      [
        { amountIdr: 10_000, reason: null },
        { amountIdr: 5400, reason: null },
        { amountIdr: 5400, reference: first.reference },
      ],
    );

    expect(notes.staff).toHaveLength(2);

    expect(notes.staff).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          membershipId: staff.membership.id,
          discounts: 1,
          discountIdr: 5400,
        }),
        expect.objectContaining({
          membershipId: colleague.membership.id,
          discounts: 2,
          discountIdr: 15_400,
        }),
      ]),
    );
  });

  it('025 D17: keeps fees apart, and tells which deliveries were late', async () => {
    const { shop, owner, staff, near, free } = await openDeliveryShop();

    /** Planned for this time, and delivered at another, if at all. */
    async function deliver(deliverAt: string, collectedAt?: string) {
      const ticket = await save(staff, orderTo(shop, near));

      await finishDirectly(ticket, []);
      await pay(staff, ticket);

      if (collectedAt) {
        await endTrip(staff, await depart(staff, ticket));
      }

      await context.prisma.ticket.update({
        where: { id: ticket.id },
        data: { deliverAt, collectedAt },
      });

      return ticket;
    }

    await deliver('2026-01-10T10:00:00.000Z', '2026-01-10T10:00:00.000Z');

    const late = await deliver(
      '2026-01-31T16:59:00.000Z',
      '2026-01-31T18:00:00.000Z',
    );

    const never = await deliver('2026-01-20T10:00:00.000Z');

    // The first minute of February at the shop.
    await deliver('2026-01-31T17:00:00.000Z');
    await deliver('2099-01-10T10:00:00.000Z');

    const switched = await save(staff, orderTo(shop, near));

    await changeDelivery(staff, switched, {
      delivery: { ...orderTo(shop, free).delivery, feeId: free.id },
    });

    const report = await openReport(owner);
    const { services, discounts, fees, valueIdr } = report.orders;

    expect(fees).toEqual({
      count: 6,
      amountIdr: 50_000,
      names: [
        { name: NEAR.name, count: 5, amountIdr: 50_000 },
        { name: FREE.name, count: 1, amountIdr: 0 },
      ],
    });

    expect(valueIdr).toBe(6 * PRICE + 50_000);

    expect(
      services.reduce((sum, { amountIdr }) => sum + amountIdr, 0) -
        discounts.amountIdr +
        fees.amountIdr,
    ).toBe(valueIdr);

    // Only what changed a total is something to look into.
    expect(report.notes).toMatchObject({
      count: 1,
      items: [
        {
          kind: 'delivery',
          reference: switched.reference,
          beforeIdr: PRICE + NEAR.amountIdr,
          amountIdr: PRICE,
          reason: null,
        },
      ],
      staff: [{ membershipId: staff.membership.id, deliveries: 1 }],
    });

    const january = await openReport(owner, {
      period: 'month',
      day: '2026-01-15',
    });

    expect(january.deliveries).toMatchObject({
      inTime: 1,
      late: 2,
      open: 0,
      unknown: 0,
      tickets: [
        { reference: never.reference, deliveredAt: null },
        {
          reference: late.reference,
          deliveredAt: '2026-01-31T18:00:00.000Z',
        },
      ],
    });

    expect(JSON.stringify(january)).not.toMatch(/Melati|Sari|3456|Tini/);
  });

  it.each([
    { period: 'custom' },
    { period: 'custom', from: '2026-01-01' },
    { period: 'custom', from: '2026-01-02', to: '2026-01-01' },
    { period: 'custom', from: '2025-01-01', to: '2026-01-02' },
    { period: 'custom', from: '2026-02-30', to: '2026-03-01' },
    { period: 'day', day: '2026-02-30' },
    { period: 'year' },
  ])('A9: refuses %j', async (query) => {
    const owner = await signInStaff(await createShop(), ['owner']);

    await ask(owner, query).expect(400);
  });

  it('counts chosen days, both included', async () => {
    const opened = await openShop();
    const owner = await signInStaff(opened.shop, ['owner']);

    await takeIn(opened, '2026-01-10T17:00:00.000Z');
    await takeIn(opened, '2026-01-13T16:59:59.999Z');
    await takeIn(opened, '2026-01-13T17:00:00.000Z');

    const report = await openReport(owner, {
      period: 'custom',
      from: '2026-01-11',
      to: '2026-01-13',
    });

    expect(report.previous).toEqual({ from: '2026-01-08', to: '2026-01-10' });
    expect(report.orders).toMatchObject({ count: 2, valueIdr: 2 * PRICE });
  });
});
