import { randomUUID } from 'node:crypto';
import type { Test } from 'supertest';
import {
  deliverySteps,
  FREE,
  NEAR,
  PHONE,
  PLANNED,
  type SettingsBody,
} from './delivery-steps';
import {
  exampleOrder,
  useShopApp,
  type Staff,
  type TicketBody,
} from './shop-fixtures';
import { ticketSteps } from './ticket-steps';

const HOUR = 60 * 60_000;

const hoursFromNow = (hours: number) =>
  new Date(Date.now() + hours * HOUR).toISOString();

const BROUGHT_BACK = { result: 'brought_back', reason: 'Nobody was home' };

type ListBody = { reference: string; [key: string]: unknown }[];

describe('Home delivery (e2e)', () => {
  const context = useShopApp();
  const { createShop, signInStaff, save } = context;

  const { openShop, finishDirectly, sendWork, work, pay, collect, reload } =
    ticketSteps(context);

  const {
    sendSettings,
    saveSettings,
    openDeliveryShop,
    orderTo,
    readyToLeave,
    sendDelivery,
    changeDelivery,
    sendDeparture,
    depart,
    sendResult,
    endTrip,
  } = deliverySteps(context);

  const sendOrder = ({ browser, membership }: Staff, order: object) =>
    browser.post('/tickets').send({ membershipId: membership.id, ...order });

  async function expectRefusal(request: Test, status: number, code?: string) {
    const response = await request;
    const { status: actual } = response;
    const { error } = response.body as { error?: { code: string } };

    expect({ status: actual, code: error?.code }).toEqual({
      status,
      code: code ?? error?.code,
    });
  }

  /** Everything saved about a ticket, to see that nothing has changed. */
  const stored = ({ id }: Pick<TicketBody, 'id'>) =>
    context.prisma.ticket.findUniqueOrThrow({
      where: { id },
      include: {
        actions: { orderBy: { actionId: 'asc' } },
        payment: true,
        collection: true,
        deliveryChanges: true,
        deliveryTrips: true,
      },
    });

  const sendHold = ({ browser, membership }: Staff, { id }: TicketBody) =>
    browser.post(`/tickets/${id}/holds`).send({
      actionId: randomUUID(),
      membershipId: membership.id,
      kind: 'dispute',
      reason: 'Says a shirt is missing',
    });

  async function get<TData>(
    { browser, membership }: Staff,
    path: string,
    query: object = {},
  ) {
    const response = await browser
      .get(path)
      .query({ membershipId: membership.id, ...query })
      .expect(200);

    return response.body as { data: TData };
  }

  describe('the settings', () => {
    it('D1: offers nothing until an owner turns it on', async () => {
      const { shop, staff } = await openShop();
      const owner = await signInStaff(shop, ['owner']);

      const isOffered = async () => {
        const { data: session } = await get<{
          shop: { offersDelivery: boolean };
        }>(staff, '/shop-session');

        const { data: rates } = await get<{ deliveryFees: object[] | null }>(
          staff,
          '/rates/current',
        );

        return [session.shop.offersDelivery, rates.deliveryFees];
      };

      const { data: none } = await get<SettingsBody>(
        owner,
        '/delivery-settings',
      );

      expect(none).toEqual({
        version: 0,
        offersDelivery: false,
        offersPickup: false,
        fees: [],
        savedAt: null,
        staffName: null,
      });

      expect(await isOffered()).toEqual([false, null]);

      const saved = await save(staff, exampleOrder(shop));

      expect(saved).toMatchObject({ delivery: null, fee: null, trips: [] });

      const { fees } = await saveSettings(owner, 0);
      const order = orderTo(shop, fees[0] ?? { id: '', ...NEAR });

      expect(await isOffered()).toEqual([
        true,
        [expect.objectContaining(NEAR), expect.objectContaining(FREE)],
      ]);

      await saveSettings(owner, 1, { offersDelivery: false });
      expect(await isOffered()).toEqual([false, null]);

      await expectRefusal(sendOrder(staff, order), 409, 'DELIVERY_CHANGED');

      await expectRefusal(
        sendDelivery(staff, saved, {
          delivery: order.delivery,
          customerPhone: PHONE,
          isConfirmed: true,
        }),
        409,
        'DELIVERY_CHANGED',
      );

      expect(
        await context.prisma.ticket.count({ where: { shopId: shop.shop.id } }),
      ).toBe(1);
    });

    it('D15: keeps the first of two changes, and repeats none', async () => {
      const shop = await createShop();
      const owner = await signInStaff(shop, ['owner']);
      const actionId = randomUUID();
      const first = await saveSettings(owner, 0, {}, actionId);

      expect(await saveSettings(owner, 0, {}, actionId)).toEqual(first);
      expect(first).toMatchObject({ version: 1, staffName: 'Staff' });

      await expectRefusal(
        sendSettings(owner, 0, { fees: [FREE] }),
        409,
        'DELIVERY_CHANGED',
      );

      const other = await signInStaff(shop, ['owner'], 'remote');

      const results = await Promise.all([
        sendSettings(owner, 1, { fees: [FREE] }),
        sendSettings(other, 1, { offersDelivery: false }),
      ]);

      expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
    });

    it.each([
      ['no fee', { fees: [] }],
      [
        'the same name twice',
        { fees: [NEAR, { ...FREE, name: 'within 2 KM' }] },
      ],
      ['a negative fee', { fees: [{ ...NEAR, amountIdr: -1 }] }],
      ['an unlikely fee', { fees: [{ ...NEAR, amountIdr: 1_000_001 }] }],
      ['a fee without a name', { fees: [{ ...NEAR, name: '  ' }] }],
    ])('refuses %s', async (_, settings) => {
      const shop = await createShop();
      const owner = await signInStaff(shop, ['owner']);

      await expectRefusal(sendSettings(owner, 0, settings), 400);
    });

    it('D12: are for an owner of the shop only', async () => {
      const { shop, owner } = await openDeliveryShop();
      const counter = await signInStaff(shop, ['counter', 'processing']);
      const elsewhere = await openDeliveryShop();

      await expectRefusal(sendSettings(counter, 1), 403);

      await counter.browser
        .get('/delivery-settings')
        .query({ membershipId: counter.membership.id })
        .expect(403);

      await saveSettings(elsewhere.owner, 1, { offersDelivery: false });

      const { data } = await get<SettingsBody>(owner, '/delivery-settings');

      expect(data).toMatchObject({ version: 1, offersDelivery: true });
    });
  });

  describe('at intake', () => {
    it('D2: adds the fee after the discount', async () => {
      const { shop, owner, staff, near } = await openDeliveryShop();

      const response = await owner.browser
        .post('/promos')
        .send({
          actionId: randomUUID(),
          membershipId: owner.membership.id,
          name: 'Promo Januari',
          percent: 10,
          serviceIds: [],
        })
        .expect(201);

      const { id: promoId } = (response.body as { data: { id: string } }).data;
      const order = { ...orderTo(shop, near), promoId };

      await expectRefusal(
        sendOrder(staff, {
          ...order,
          payment: { amountIdr: 48_600, method: 'cash' },
        }),
        400,
      );

      const saved = await save(staff, {
        ...order,
        payment: { amountIdr: 58_600, method: 'cash' },
      });

      expect(saved).toMatchObject({
        totalIdr: 58_600,
        discount: { amountIdr: 5400 },
        fee: near,
        delivery: {
          address: 'Jl. Melati 5',
          note: 'Green gate',
          deliverAt: PLANNED,
        },
        payment: { amountIdr: 58_600 },
      });

      // A lost reply. The same order at another address is another order.
      const paid = { ...order, payment: { amountIdr: 58_600, method: 'cash' } };

      expect(await save(staff, paid)).toEqual(saved);

      await expectRefusal(
        sendOrder(staff, {
          ...paid,
          delivery: { ...order.delivery, address: 'Jl. Mawar 1' },
        }),
        409,
      );
    });

    it('D3: needs a phone number, an address, a time and a fee', async () => {
      const { shop, staff, near } = await openDeliveryShop();
      const other = await openDeliveryShop();
      const { delivery, ...order } = orderTo(shop, near);

      const incomplete = [
        { customerPhone: ' ' },
        { delivery: { ...delivery, address: ' ' } },
        { delivery: { ...delivery, address: 'a'.repeat(301) } },
        { delivery: { ...delivery, note: 'a'.repeat(201) } },
        { delivery: { ...delivery, deliverAt: undefined } },
        { delivery: { ...delivery, feeId: undefined } },
        // A minute before the laundry is finished.
        { delivery: { ...delivery, deliverAt: '2099-12-28T06:59:00.000Z' } },
      ];

      for (const change of incomplete) {
        await expectRefusal(
          sendOrder(staff, { ...order, delivery, ...change }),
          400,
        );
      }

      await expectRefusal(
        sendOrder(staff, {
          ...order,
          delivery: { ...delivery, feeId: other.near.id },
        }),
        409,
        'DELIVERY_CHANGED',
      );

      expect(
        await context.prisma.ticket.count({ where: { shopId: shop.shop.id } }),
      ).toBe(0);
    });

    it('suggests where the last delivery of a customer went', async () => {
      const { shop, staff, near } = await openDeliveryShop();

      await save(staff, orderTo(shop, near));
      await save(staff, { ...exampleOrder(shop), customerPhone: PHONE });

      const response = await staff.browser
        .post('/customers/search')
        .send({ membershipId: staff.membership.id, query: 'sari' })
        .expect(200);

      expect(response.body).toMatchObject({
        data: [
          {
            name: 'Ibu Sari',
            delivery: { address: 'Jl. Melati 5', note: 'Green gate' },
          },
        ],
      });
    });
  });

  describe('a change after intake', () => {
    const delivery = {
      address: 'Jl. Melati 5',
      deliverAt: PLANNED,
    };

    it('D9: moves the total of an unpaid order, and keeps the history', async () => {
      const { shop, staff, near } = await openDeliveryShop();

      const saved = await save(staff, {
        ...exampleOrder(shop),
        customerPhone: PHONE,
      });

      const change = { delivery: { ...delivery, feeId: near.id } };

      await expectRefusal(sendDelivery(staff, saved, change), 400);

      const actionId = randomUUID();

      const added = await changeDelivery(
        staff,
        saved,
        { ...change, isConfirmed: true },
        actionId,
      );

      expect(added).toMatchObject({
        totalIdr: 64_000,
        revision: 2,
        fee: near,
        deliveryChanges: [
          {
            before: { delivery: null, fee: null, totalIdr: 54_000 },
            after: { delivery, fee: near, totalIdr: 64_000 },
            checkedBy: 'phone_call',
            addedPhone: null,
            staffName: 'Staff',
          },
        ],
      });

      expect(
        await changeDelivery(
          staff,
          saved,
          { ...change, isConfirmed: true },
          actionId,
        ),
      ).toEqual(added);

      // Someone else still sees the order as it was.
      await expectRefusal(
        sendDelivery(staff, saved, { delivery: null }),
        409,
        'TICKET_CHANGED',
      );

      // Another time is no other address, so there is nothing to confirm.
      const moved = await changeDelivery(staff, added, {
        delivery: { ...change.delivery, deliverAt: '2099-12-29T08:00:00.000Z' },
      });

      expect(moved.deliveryChanges[0]?.checkedBy).toBeNull();

      await expectRefusal(
        sendDelivery(staff, moved, {
          delivery: {
            ...change.delivery,
            deliverAt: '2099-12-29T08:00:00.000Z',
          },
        }),
        400,
      );

      const back = await changeDelivery(staff, moved, { delivery: null });

      expect(back).toMatchObject({
        totalIdr: 54_000,
        delivery: null,
        fee: null,
        revision: 4,
      });

      expect(back.deliveryChanges).toHaveLength(3);
      expect(await reload(staff, back)).toEqual(back);
    });

    it('adds the number of someone who shows the ticket', async () => {
      const { shop, staff, near } = await openDeliveryShop();
      const saved = await save(staff, exampleOrder(shop));

      const change = {
        delivery: { ...delivery, feeId: near.id },
        isConfirmed: true,
      };

      await expectRefusal(sendDelivery(staff, saved, change), 400);

      const changed = await changeDelivery(staff, saved, {
        ...change,
        customerPhone: PHONE,
      });

      expect(changed).toMatchObject({
        customerPhone: PHONE,
        deliveryChanges: [{ checkedBy: 'ticket_shown', addedPhone: PHONE }],
      });

      // Nobody can replace a number like this.
      await expectRefusal(
        sendDelivery(staff, changed, {
          delivery: { ...change.delivery, address: 'Jl. Mawar 1' },
          customerPhone: '0813 0000 0000',
          isConfirmed: true,
        }),
        400,
      );
    });

    it('D10: never changes the total of a paid order', async () => {
      const { shop, staff, near, free } = await openDeliveryShop();

      const collected = await pay(
        staff,
        await save(staff, { ...exampleOrder(shop), customerPhone: PHONE }),
      );

      const change = (feeId: string) => ({
        delivery: { ...delivery, feeId },
        isConfirmed: true,
      });

      await expectRefusal(
        sendDelivery(staff, collected, change(near.id)),
        409,
        'ALREADY_PAID',
      );

      const added = await changeDelivery(staff, collected, change(free.id));

      expect(added).toMatchObject({ totalIdr: 54_000, fee: free });

      const delivered = await pay(
        staff,
        await save(staff, orderTo(shop, near)),
      );

      const switched = await changeDelivery(staff, delivered, {
        delivery: null,
      });

      expect(switched).toMatchObject({
        totalIdr: 64_000,
        delivery: null,
        fee: near,
      });

      // It was paid for, so it can still be brought.
      expect(
        await changeDelivery(staff, switched, change(near.id)),
      ).toMatchObject({ totalIdr: 64_000, fee: near });
    });

    it('lets a finished order leave earlier, but never in the past', async () => {
      const { shop, staff, near } = await openDeliveryShop();
      const saved = await save(staff, orderTo(shop, near));

      const at = (deliverAt: string) => ({
        delivery: { ...delivery, deliverAt, feeId: near.id },
      });

      await expectRefusal(sendDelivery(staff, saved, at(hoursFromNow(2))), 400);
      await finishDirectly(saved, []);

      await expectRefusal(
        sendDelivery(staff, saved, at(hoursFromNow(-1))),
        400,
      );

      const soon = hoursFromNow(2);

      expect(
        (await changeDelivery(staff, saved, at(soon))).delivery?.deliverAt,
      ).toBe(soon);
    });

    it('keeps the old terms of an order after the shop stopped', async () => {
      const { shop, owner, staff, near } = await openDeliveryShop();
      const saved = await save(staff, orderTo(shop, near));

      await saveSettings(owner, 1, { offersDelivery: false, fees: [] });

      const moved = await changeDelivery(staff, saved, {
        delivery: { ...delivery, address: 'Jl. Mawar 1', feeId: near.id },
        isConfirmed: true,
      });

      expect(moved).toMatchObject({ totalIdr: 64_000, fee: near });

      await finishDirectly(moved, []);
      await pay(staff, moved);
      expect((await depart(staff, moved)).status).toBe('out_for_delivery');
    });

    it('goes together with a correction by the owner', async () => {
      const { shop, owner, staff, near } = await openDeliveryShop();
      const saved = await save(staff, orderTo(shop, near));

      const correct = (change: object) =>
        owner.browser.post(`/tickets/${saved.id}/correction`).send({
          actionId: randomUUID(),
          membershipId: owner.membership.id,
          expectedRevision: 1,
          reason: 'Weighed again',
          customerName: saved.customerName,
          customerPhone: PHONE,
          promisedAt: saved.promisedAt,
          lines: saved.lines.map(({ id, label, quantity }) => ({
            lineId: id,
            quantity: label === 'Cuci Setrika' ? 400 : quantity,
          })),
          ...change,
        });

      await expectRefusal(correct({ customerPhone: undefined }), 400);

      const response = await correct({}).expect(200);

      expect(response.body).toMatchObject({
        data: { totalIdr: 71_000, fee: near },
      });

      await expectRefusal(
        sendDelivery(staff, saved, { delivery: null }),
        409,
        'TICKET_CHANGED',
      );
    });
  });

  describe('a trip', () => {
    it('D4: starts only when a collection could, for a delivery', async () => {
      const { shop, staff, near } = await openDeliveryShop();
      const saved = await save(staff, orderTo(shop, near));

      const refuse = (code: string, ticket = saved) =>
        expectRefusal(sendDeparture(staff, ticket), 409, code);

      await refuse('NOT_READY');
      await finishDirectly(saved, []);
      await refuse('NOT_PAID');
      await pay(staff, saved);
      await refuse('TICKET_CHANGED', { ...saved, revision: 2 });
      await sendHold(staff, saved).expect(200);
      await refuse('ON_HOLD');

      const collected = await save(staff, exampleOrder(shop));

      await finishDirectly(collected, []);
      await pay(staff, collected);
      await refuse('NOT_FOR_DELIVERY', collected);

      expect(
        await context.prisma.deliveryTrip.count({
          where: { shopId: shop.shop.id },
        }),
      ).toBe(0);
    });

    it('names someone of the shop, or anyone else', async () => {
      const { shop, staff, ticket } = await readyToLeave();
      const elsewhere = await openDeliveryShop();

      const { data: couriers } = await get<
        { membershipId: string; name: string }[]
      >(staff, '/couriers');

      expect(couriers).toHaveLength(2);

      await expectRefusal(sendDeparture(staff, ticket, {}), 400);

      await expectRefusal(
        sendDeparture(staff, ticket, {
          courierId: elsewhere.staff.membership.id,
        }),
        400,
      );

      const actionId = randomUUID();
      const courier = { courierId: staff.membership.id };
      const out = await depart(staff, ticket, courier, actionId);

      expect(out).toMatchObject({
        isRepeat: false,
        status: 'out_for_delivery',
        trips: [{ actionId, courierName: 'Staff', outcome: null }],
      });

      // Only the first reply may say to hand over the bag.
      expect(await depart(staff, ticket, courier, actionId)).toEqual({
        ...out,
        isRepeat: true,
      });

      await context.prisma.membership.updateMany({
        where: { shopId: shop.shop.id, id: staff.membership.id },
        data: { active: false },
      });

      expect(
        await context.prisma.deliveryTrip.findFirst({
          where: { ticketId: ticket.id },
          select: { courierName: true },
        }),
      ).toEqual({ courierName: 'Staff' });
    });

    it('D5: stops every change that needs the laundry', async () => {
      const { staff, owner, ticket } = await readyToLeave();
      const out = await depart(staff, ticket);
      const before = await stored(out);

      const common = (by: Staff) => ({
        actionId: randomUUID(),
        membershipId: by.membership.id,
        expectedRevision: 1,
        reason: 'Changed their mind',
      });

      const requests = [
        collect(staff, out),
        sendDeparture(staff, out),
        sendDelivery(staff, out, { delivery: null }),
        sendWork(staff, out, 'Bed Cover', 'reopen'),
        staff.browser
          .post(`/tickets/${out.id}/cancellation`)
          .send({ ...common(staff), refundMethod: 'cash' }),
        owner.browser.post(`/tickets/${out.id}/correction`).send({
          ...common(owner),
          customerName: 'Ibu Sri',
          customerPhone: PHONE,
          promisedAt: out.promisedAt,
          lines: out.lines.map(({ id, quantity }) => ({
            lineId: id,
            quantity,
          })),
        }),
      ];

      for (const request of requests) {
        await expectRefusal(request, 409, 'OUT_FOR_DELIVERY');
      }

      expect(await stored(out)).toEqual(before);
    });

    it('D6: ends in one handover, whoever records it', async () => {
      const { staff, ticket } = await readyToLeave();
      const out = await depart(staff, ticket);
      const actionIds = [randomUUID(), randomUUID()];
      const result = { result: 'delivered', receivedBy: ' Bu  Tini ' };

      const replies = await Promise.all(
        actionIds.map((actionId) => sendResult(staff, out, result, actionId)),
      );

      expect(replies.map(({ status }) => status).sort()).toEqual([200, 409]);

      expect(replies.find(({ status }) => status === 409)?.body).toMatchObject({
        error: { code: 'ALREADY_COLLECTED' },
      });

      const first = replies.findIndex(({ status }) => status === 200);

      const delivered = await endTrip(staff, out, result, actionIds[first]);

      expect(delivered).toMatchObject({
        status: 'collected',
        outAt: null,
        collection: { actionId: actionIds[first] },
        trips: [
          {
            outcome: {
              actionId: actionIds[first],
              result: 'delivered',
              receivedBy: 'Bu Tini',
              returnReason: null,
            },
          },
        ],
      });

      expect(
        await context.prisma.collection.count({
          where: { ticketId: ticket.id },
        }),
      ).toBe(1);

      await expectRefusal(
        sendResult(staff, out, BROUGHT_BACK),
        409,
        'ALREADY_COLLECTED',
      );

      await expectRefusal(
        sendDeparture(staff, ticket),
        409,
        'ALREADY_COLLECTED',
      );
    });

    it('needs a receiver or a reason, and a trip of the ticket', async () => {
      const { staff, ticket } = await readyToLeave();
      const other = await readyToLeave();
      const out = await depart(staff, ticket);
      const otherOut = await depart(other.staff, other.ticket);

      await expectRefusal(sendResult(staff, out, { result: 'delivered' }), 400);

      await expectRefusal(
        sendResult(staff, out, { result: 'brought_back', reason: ' ' }),
        400,
      );

      await expectRefusal(
        sendResult(staff, { id: out.id, trips: otherOut.trips }),
        404,
      );

      await expectRefusal(sendResult(staff, otherOut), 404);
      expect((await reload(staff, out)).status).toBe('out_for_delivery');
    });

    it('D7: can fail and be tried again', async () => {
      const { staff, near, ticket } = await readyToLeave();
      const out = await depart(staff, ticket);
      const back = await endTrip(staff, out, BROUGHT_BACK);

      expect(back).toMatchObject({
        status: 'ready',
        outAt: null,
        collection: null,
        trips: [{ outcome: { returnReason: 'Nobody was home' } }],
      });

      await expectRefusal(sendResult(staff, out), 409, 'TRIP_ENDED');
      await expectRefusal(collect(staff, back), 409, 'FOR_DELIVERY');

      const moved = await changeDelivery(staff, back, {
        delivery: {
          address: 'Jl. Melati 5',
          note: 'Green gate',
          deliverAt: hoursFromNow(24),
          feeId: near.id,
        },
      });

      const delivered = await endTrip(
        staff,
        await depart(staff, moved, { courierName: 'Mas Joko' }),
      );

      expect(delivered.status).toBe('collected');

      expect(
        delivered.trips.map(({ courierName, outcome }) => [
          courierName,
          outcome?.result,
        ]),
      ).toEqual([
        ['Mas Joko', 'delivered'],
        ['Pak Budi', 'brought_back'],
      ]);
    });

    it('lets the customer collect an order after all', async () => {
      const { staff, ticket } = await readyToLeave();

      const back = await endTrip(
        staff,
        await depart(staff, ticket),
        BROUGHT_BACK,
      );

      const switched = await changeDelivery(staff, back, { delivery: null });

      await collect(staff, switched).expect(200);
      expect((await reload(staff, ticket)).status).toBe('collected');
    });

    it('D8: starts once, and never beside a collection', async () => {
      const { staff, ticket } = await readyToLeave();

      const departures = await Promise.all([
        sendDeparture(staff, ticket),
        sendDeparture(staff, ticket, { courierName: 'Mas Joko' }),
      ]);

      expect(departures.map(({ status }) => status).sort()).toEqual([200, 409]);

      const second = await readyToLeave();

      const [switched, left] = await Promise.all([
        sendDelivery(second.staff, second.ticket, { delivery: null }),
        sendDeparture(second.staff, second.ticket),
      ]);

      expect([switched.status, left.status].sort()).toEqual([200, 409]);

      expect(
        await context.prisma.deliveryTrip.count({
          where: { ticketId: { in: [ticket.id, second.ticket.id] } },
        }),
      ).toBe(1 + (left.status === 200 ? 1 : 0));
    });

    it('D11: waits for the owner while it is disputed', async () => {
      const { staff, owner, ticket } = await readyToLeave();
      const out = await depart(staff, ticket);

      const response = await sendHold(staff, out).expect(200);
      const held = (response.body as { data: TicketBody }).data;

      await expectRefusal(sendResult(staff, out), 409, 'ON_HOLD');
      await expectRefusal(sendResult(staff, out, BROUGHT_BACK), 409, 'ON_HOLD');

      await owner.browser
        .post(`/tickets/${out.id}/holds/${held.holds[0]?.actionId}/resolution`)
        .send({
          actionId: randomUUID(),
          membershipId: owner.membership.id,
          note: 'Found the shirt',
        })
        .expect(200);

      expect((await endTrip(staff, out)).status).toBe('collected');
    });

    it('D12: is for counter staff at the shop only', async () => {
      const { shop, owner, staff, near, ticket } = await readyToLeave();
      const elsewhere = await openDeliveryShop();
      const processing = await signInStaff(shop, ['processing']);
      const away = await signInStaff(shop, ['counter'], 'remote');

      const second = await save(staff, orderTo(shop, near));

      await finishDirectly(second, []);
      const out = await depart(staff, await pay(staff, second));
      const before = [await stored(ticket), await stored(out)];

      for (const [person, status] of [
        [processing, 403],
        [owner, 403],
        [away, 403],
        [elsewhere.staff, 404],
      ] as const) {
        await expectRefusal(sendDeparture(person, ticket), status);
        await expectRefusal(sendResult(person, out), status);

        await expectRefusal(
          sendDelivery(person, ticket, { delivery: null }),
          status,
        );
      }

      await processing.browser
        .get('/couriers')
        .query({ membershipId: processing.membership.id })
        .expect(403);

      expect([await stored(ticket), await stored(out)]).toEqual(before);
    });
  });

  it('D13: lists deliveries by planned time, apart from collections', async () => {
    const { shop, owner, staff, near } = await openDeliveryShop();

    const at = async (deliverAt: string) => {
      const ticket = await save(staff, orderTo(shop, near));

      await finishDirectly(ticket, []);

      await context.prisma.ticket.update({
        where: { id: ticket.id },
        data: { deliverAt },
      });

      return pay(staff, ticket);
    };

    const later = await at(hoursFromNow(30));
    const late = await at(hoursFromNow(-2));
    const out = await depart(staff, await at(hoursFromNow(-1)));
    const collected = await save(staff, exampleOrder(shop));

    await finishDirectly(collected, []);
    await save(staff, orderTo(shop, near));

    const { data: list } = await get<ListBody>(staff, '/tickets', {
      list: 'deliveries',
    });

    expect(
      list.map(({ reference, status, isLateForDelivery }) => [
        reference,
        status,
        isLateForDelivery,
      ]),
    ).toEqual([
      [late.reference, 'ready', true],
      [out.reference, 'out_for_delivery', true],
      [later.reference, 'ready', false],
    ]);

    const { data: waiting } = await get<ListBody>(staff, '/tickets', {
      list: 'awaiting-collection',
    });

    expect(waiting.map(({ reference }) => reference)).toEqual([
      collected.reference,
    ]);

    const { data: counts } = await get<object>(staff, '/tickets/counts');

    expect(counts).toMatchObject({
      'awaiting-collection': 1,
      deliveries: 3,
      unfinished: 1,
    });

    const { data: overview } = await get<{
      deliveries: { total: number; tickets: ListBody };
      awaitingCollection: { total: number };
    }>(owner, '/overview');

    expect(overview.awaitingCollection.total).toBe(1);
    expect(overview.deliveries.total).toBe(3);

    expect(JSON.stringify(overview)).not.toMatch(
      /Melati|Green gate|Sari|3456|Budi/,
    );
  });

  it('D14: tells the customer each thing once', async () => {
    const { shop, staff, near } = await openDeliveryShop();

    await context.prisma.shop.update({
      where: { id: shop.shop.id },
      data: { whatsappSince: new Date() },
    });

    const saved = await save(staff, {
      ...orderTo(shop, near),
      lines: [{ serviceId: shop.serviceIds.bedCover, quantity: 1 }],
      whatsappUpdates: true,
    });

    const started = await work(staff, saved, 'Bed Cover', 'start');
    const finished = await work(staff, started, 'Bed Cover', 'finish');

    await pay(staff, finished);
    await endTrip(staff, await depart(staff, finished), BROUGHT_BACK);
    await endTrip(staff, await depart(staff, finished));

    const messages = await context.prisma.ticketMessage.findMany({
      where: { ticketId: saved.id },
      orderBy: { createdAt: 'asc' },
    });

    expect(messages.map(({ kind }) => kind)).toEqual([
      'received',
      'ready',
      'paid',
      'on_the_way',
    ]);
  });
});
