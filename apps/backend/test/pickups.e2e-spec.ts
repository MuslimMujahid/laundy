import { randomUUID } from 'node:crypto';
import type { Test } from 'supertest';
import { deliverySteps, NEAR, PLANNED } from './delivery-steps';
import {
  AGREED,
  pickupSteps,
  type PickupBody,
  type PickupTermsBody,
} from './pickup-steps';
import {
  exampleOrder,
  useShopApp,
  type FeeBody,
  type Staff,
  type TicketBody,
} from './shop-fixtures';
import { ticketSteps } from './ticket-steps';

const DAY = 24 * 60 * 60_000;

/** What the example order costs without a fee. */
const LAUNDRY_IDR = 54_000;

describe('Home pickup (e2e)', () => {
  const context = useShopApp();
  const { createShop, signInStaff, save } = context;
  const { openShop, pay, reload } = ticketSteps(context);

  const { sendSettings, saveSettings, sendDelivery, changeDelivery } =
    deliverySteps(context);

  const {
    sendRequest,
    request,
    sendStep,
    takeStep,
    listPickups,
    openPickupShop,
    openPickup,
    fetchedOrder,
  } = pickupSteps(context);

  const sendOrder = ({ browser, membership }: Staff, order: object) =>
    browser.post('/tickets').send({ membershipId: membership.id, ...order });

  async function expectRefusal(sent: Test, status: number, code?: string) {
    const response = await sent;
    const { status: actual } = response;
    const { error } = response.body as { error?: { code: string } };

    expect({ status: actual, code: error?.code }).toEqual({
      status,
      code: code ?? error?.code,
    });
  }

  /** Everything saved about a request, to see that nothing has changed. */
  const stored = (id: string) =>
    context.prisma.pickup.findUniqueOrThrow({
      where: { id },
      include: { changes: { orderBy: { revision: 'asc' } }, ticket: true },
    });

  async function find({ browser, membership }: Staff, { id }: PickupBody) {
    const response = await browser
      .get(`/pickups/${id}`)
      .query({ membershipId: membership.id })
      .expect(200);

    return (response.body as { data: PickupBody }).data;
  }

  async function offered({ browser }: Staff) {
    const session = await browser.get('/shop-session').expect(200);
    const rates = await browser.get('/rates/current').expect(200);

    const { shop } = (
      session.body as {
        data: { shop: { offersPickup: boolean; hasOpenPickups: boolean } };
      }
    ).data;

    const { pickupFees } = (rates.body as { data: { pickupFees: FeeBody[] } })
      .data;

    return [
      shop.offersPickup,
      shop.hasOpenPickups,
      pickupFees.map(({ name }) => name),
    ];
  }

  const deliveryTo = ({ id: feeId }: FeeBody) => ({
    address: 'Jl. Melati 5',
    deliverAt: PLANNED,
    feeId,
  });

  describe('a request', () => {
    it('P1: is only possible while the shop offers it', async () => {
      const { shop, staff } = await openShop();
      const owner = await signInStaff(shop, ['owner']);

      expect(await offered(staff)).toEqual([false, false, []]);
      await expectRefusal(sendRequest(staff), 409, 'DELIVERY_CHANGED');

      // Home delivery alone doesn't bring it along.
      await saveSettings(owner, 0);
      await expectRefusal(sendRequest(staff), 409, 'DELIVERY_CHANGED');

      const names = ['Within 2 km', 'Next door'];
      const pickupOnly = { offersDelivery: false, offersPickup: true };

      expect(await saveSettings(owner, 1, pickupOnly)).toMatchObject({
        version: 2,
        ...pickupOnly,
      });

      expect(await offered(staff)).toEqual([true, false, names]);

      const pickup = await request(staff);

      await saveSettings(owner, 2, {
        offersDelivery: false,
        offersPickup: false,
      });

      // The open one goes on, with a fee that still means something.
      expect(await offered(staff)).toEqual([false, true, names]);
      await expectRefusal(sendRequest(staff), 409, 'DELIVERY_CHANGED');

      await takeStep(staff, 'cancellation', pickup, { reason: 'No answer' });
      expect(await offered(staff)).toEqual([false, false, names]);

      expect(
        await context.prisma.pickup.count({ where: { shopId: shop.shop.id } }),
      ).toBe(1);
    });

    it('needs a fee in the settings, as delivery does', async () => {
      const shop = await createShop();
      const owner = await signInStaff(shop, ['owner']);

      await expectRefusal(
        sendSettings(owner, 0, {
          offersDelivery: false,
          offersPickup: true,
          fees: [],
        }),
        400,
      );
    });

    it.each<[string, Partial<Record<keyof PickupTermsBody, unknown>>]>([
      ['no name', { customerName: ' ' }],
      ['no phone number', { customerPhone: undefined }],
      ['no address', { address: '  ' }],
      ['an endless address', { address: 'x'.repeat(301) }],
      ['an endless note', { note: 'x'.repeat(201) }],
      ['no time', { pickupAt: undefined }],
      ['a time without a zone', { pickupAt: '2099-12-20T08:00' }],
      ['a time in the past', { pickupAt: '2020-12-20T08:00:00Z' }],
    ])('P2: is refused with %s', async (_, terms) => {
      const { staff } = await openPickupShop();

      await expectRefusal(sendRequest(staff, terms), 400);
      expect(await listPickups(staff)).toEqual([]);
    });

    it('P2: gets the next number of the shop', async () => {
      const { staff } = await openPickupShop();
      const elsewhere = await openPickupShop();

      const first = await request(staff, { note: ' Green \n gate ' });

      expect(first).toEqual({
        ...AGREED,
        id: first.id,
        reference: 'J-0001',
        state: 'requested',
        revision: 1,
        endedAt: null,
        ticketReference: null,
        changes: [
          {
            actionId: expect.any(String) as string,
            kind: 'requested',
            terms: AGREED,
            reason: null,
            staffName: 'Staff',
            changedAt: expect.any(String) as string,
          },
        ],
      });

      expect(await request(staff, { note: '' })).toMatchObject({
        reference: 'J-0002',
        note: null,
      });

      expect(await request(elsewhere.staff)).toMatchObject({
        reference: 'J-0001',
      });
    });

    it('P2: is saved once, however often it is sent', async () => {
      const { staff } = await openPickupShop();
      const actionId = randomUUID();

      const replies = await Promise.all([
        sendRequest(staff, {}, actionId),
        sendRequest(staff, {}, actionId),
      ]);

      expect(replies.map(({ status }) => status)).toEqual([201, 201]);
      expect(replies[0].body).toEqual(replies[1].body);

      await expectRefusal(
        sendRequest(staff, { address: 'Jl. Mawar 1' }, actionId),
        409,
        'ACTION_CONTENT_MISMATCH',
      );

      expect(await listPickups(staff)).toHaveLength(1);
    });

    it('P3: is changed, received and cancelled once each', async () => {
      const { staff, pickup } = await openPickup();
      const moved = { ...AGREED, pickupAt: '2099-12-21T08:00:00.000Z' };

      const steps = [
        ['changes', moved, { ...moved, note: 'Ring twice' }],
        ['arrival', {}, null],
        ['cancellation', { reason: 'Changed her mind' }, { reason: 'Other' }],
      ] as const;

      let latest = pickup;

      for (const [step, content, other] of steps) {
        const actionId = randomUUID();
        const before = latest;

        latest = await takeStep(staff, step, before, content, actionId);

        expect(await takeStep(staff, step, before, content, actionId)).toEqual(
          latest,
        );

        if (other) {
          await expectRefusal(
            sendStep(staff, step, before, other, actionId),
            409,
            'ACTION_CONTENT_MISMATCH',
          );
        }
      }

      expect(latest).toMatchObject({
        ...moved,
        state: 'cancelled',
        revision: 4,
        endedAt: latest.changes[0]?.changedAt,
        changes: [
          { kind: 'cancelled', reason: 'Changed her mind', terms: null },
          { kind: 'arrived', reason: null, terms: null },
          { kind: 'changed', terms: moved },
          { kind: 'requested', terms: AGREED },
        ],
      });

      expect(await find(staff, pickup)).toEqual(latest);
    });

    it('P4: refuses an action from an older page, or after its end', async () => {
      const { staff, pickup } = await openPickup();
      const change = { ...AGREED, note: 'Ring twice' };
      const changed = await takeStep(staff, 'changes', pickup, change);
      const before = await stored(pickup.id);
      const reason = { reason: 'No answer' };

      for (const [step, content] of [
        ['changes', AGREED],
        ['arrival', {}],
        ['cancellation', reason],
      ] as const) {
        await expectRefusal(
          sendStep(staff, step, pickup, content),
          409,
          'PICKUP_CHANGED',
        );
      }

      expect(await stored(pickup.id)).toEqual(before);

      const here = await takeStep(staff, 'arrival', changed);

      await expectRefusal(
        sendStep(staff, 'arrival', here),
        409,
        'PICKUP_CHANGED',
      );

      await expectRefusal(sendStep(staff, 'cancellation', here), 400);

      const ended = await takeStep(staff, 'cancellation', here, reason);

      await expectRefusal(
        sendStep(staff, 'changes', ended, change),
        409,
        'PICKUP_CHANGED',
      );
    });

    it('can change while its time has passed, but not to the past', async () => {
      const { staff, pickup } = await openPickup();
      const passed = new Date(Date.now() - DAY).toISOString();

      await context.prisma.pickup.update({
        where: { id: pickup.id },
        data: { pickupAt: passed },
      });

      const change = { ...AGREED, pickupAt: passed, note: 'Ring twice' };
      const changed = await takeStep(staff, 'changes', pickup, change);

      expect(changed).toMatchObject({ note: 'Ring twice', pickupAt: passed });

      await expectRefusal(
        sendStep(staff, 'changes', changed, {
          ...change,
          pickupAt: new Date(Date.now() - 2 * DAY).toISOString(),
        }),
        400,
      );
    });
  });

  describe('its order', () => {
    it('P5: takes over the request, once', async () => {
      const { shop, staff, pickup, near } = await openPickup();

      await takeStep(staff, 'arrival', pickup);

      const order = fetchedOrder(shop, pickup, near);
      const saved = await save(staff, order);

      expect(saved).toMatchObject({
        reference: 'W-0001',
        delivery: null,
        fee: NEAR,
        pickup: { reference: 'J-0001' },
        totalIdr: LAUNDRY_IDR + NEAR.amountIdr,
      });

      expect(await save(staff, order)).toEqual(saved);
      expect(await reload(staff, saved)).toEqual(saved);

      expect(await find(staff, pickup)).toMatchObject({
        state: 'ordered',
        endedAt: expect.any(String) as string,
        ticketReference: 'W-0001',
      });

      await expectRefusal(
        sendOrder(staff, { ...order, pickup: undefined }),
        409,
        'ACTION_CONTENT_MISMATCH',
      );

      await expectRefusal(
        sendOrder(staff, fetchedOrder(shop, pickup, near)),
        409,
        'PICKUP_CHANGED',
      );
    });

    it('P6: is the only one, whoever saves it', async () => {
      const { shop, staff, pickup, near } = await openPickup();
      const colleague = await signInStaff(shop, ['counter']);

      const orders = await Promise.all([
        sendOrder(staff, fetchedOrder(shop, pickup, near)),
        sendOrder(colleague, fetchedOrder(shop, pickup, near)),
      ]);

      expect(orders.map(({ status }) => status).sort()).toEqual([201, 409]);

      const other = await request(staff);

      const [ordered, cancelled] = await Promise.all([
        sendOrder(staff, fetchedOrder(shop, other, near)),
        sendStep(colleague, 'cancellation', other, { reason: 'No answer' }),
      ]);

      expect([ordered.status === 201, cancelled.status === 200].sort()).toEqual(
        [false, true],
      );

      const { state, ticket } = await stored(other.id);

      expect([state, ticket !== null]).toEqual(
        ordered.status === 201 ? ['ordered', true] : ['cancelled', false],
      );
    });

    it('P7: has one fee, for one way or both', async () => {
      const { shop, owner, staff, near, free } = await openPickupShop();

      const both = await save(staff, {
        ...fetchedOrder(shop, await request(staff)),
        delivery: deliveryTo(near),
      });

      expect(both).toMatchObject({
        fee: NEAR,
        totalIdr: LAUNDRY_IDR + NEAR.amountIdr,
        delivery: { address: 'Jl. Melati 5' },
        pickup: { reference: 'J-0001' },
      });

      expect(
        await save(staff, fetchedOrder(shop, await request(staff), free)),
      ).toMatchObject({ fee: free, totalIdr: LAUNDRY_IDR });

      const pickup = await request(staff);
      const before = await stored(pickup.id);
      const old = fetchedOrder(shop, pickup, near);

      await expectRefusal(sendOrder(staff, fetchedOrder(shop, pickup)), 400);

      await expectRefusal(
        sendOrder(staff, { ...old, delivery: deliveryTo(near) }),
        400,
      );

      await saveSettings(owner, 1, { offersPickup: true });
      await expectRefusal(sendOrder(staff, old), 409, 'DELIVERY_CHANGED');
      expect(await stored(pickup.id)).toEqual(before);

      // Without any fee left, there is nothing to choose.
      await saveSettings(owner, 2, { offersDelivery: false, fees: [] });

      expect(
        await save(staff, fetchedOrder(shop, pickup, undefined)),
      ).toMatchObject({ fee: null, totalIdr: LAUNDRY_IDR });
    });

    it('P8: keeps a fee when the customer collects it after all', async () => {
      const { shop, staff, near, free, pickup } = await openPickup();

      const fetched = await save(staff, {
        ...fetchedOrder(shop, pickup),
        delivery: deliveryTo(near),
      });

      const collects = await changeDelivery(staff, fetched, { delivery: null });

      expect(collects).toMatchObject({
        delivery: null,
        fee: NEAR,
        totalIdr: LAUNDRY_IDR + NEAR.amountIdr,
      });

      const cheaper = await changeDelivery(staff, collects, {
        delivery: null,
        pickupFeeId: free.id,
      });

      expect(cheaper).toMatchObject({ fee: free, totalIdr: LAUNDRY_IDR });

      await expectRefusal(
        sendDelivery(staff, cheaper, {
          delivery: deliveryTo(near),
          pickupFeeId: free.id,
          isConfirmed: true,
        }),
        400,
      );

      const paid = await pay(staff, cheaper);

      await expectRefusal(
        sendDelivery(staff, paid, { delivery: null, pickupFeeId: near.id }),
        409,
        'ALREADY_PAID',
      );

      const delivered = await changeDelivery(staff, paid, {
        delivery: deliveryTo(free),
        isConfirmed: true,
      });

      expect(
        await changeDelivery(staff, delivered, { delivery: null }),
      ).toMatchObject({ fee: free, totalIdr: LAUNDRY_IDR });

      const brought = await save(staff, exampleOrder(shop));

      await expectRefusal(
        sendDelivery(staff, brought, { delivery: null, pickupFeeId: near.id }),
        400,
      );
    });

    it('suggests the address next time', async () => {
      const { shop, staff, near, pickup } = await openPickup();

      await save(staff, fetchedOrder(shop, pickup, near));

      const response = await staff.browser
        .post('/customers/search')
        .send({ membershipId: staff.membership.id, query: 'sari' })
        .expect(200);

      expect(response.body).toMatchObject({
        data: [{ delivery: { address: AGREED.address, note: AGREED.note } }],
      });
    });
  });

  it('P9: is for counter staff at the shop only', async () => {
    const { shop, staff, owner, near, pickup } = await openPickup();
    const elsewhere = await openPickupShop();
    const before = await stored(pickup.id);

    const others: [Staff, number, number][] = [
      [await signInStaff(shop, ['processing']), 403, 403],
      [owner, 403, 403],
      [await signInStaff(shop, ['owner', 'counter'], 'remote'), 403, 403],
      // Another shop reads its own list, but nothing of this one.
      [elsewhere.staff, 200, 404],
    ];

    for (const [other, listStatus, status] of others) {
      const query = { membershipId: other.membership.id };
      const list = await other.browser.get('/pickups').query(query);

      expect(list.status).toBe(listStatus);

      if (listStatus === 200) {
        expect(list.body).toMatchObject({ data: [] });
      }

      await expectRefusal(
        other.browser.get(`/pickups/${pickup.id}`).query(query),
        status,
      );

      await expectRefusal(sendStep(other, 'changes', pickup, AGREED), status);
      await expectRefusal(sendStep(other, 'arrival', pickup), status);

      await expectRefusal(
        sendStep(other, 'cancellation', pickup, { reason: 'No answer' }),
        status,
      );
    }

    await expectRefusal(
      sendOrder(
        elsewhere.staff,
        fetchedOrder(elsewhere.shop, pickup, elsewhere.near),
      ),
      404,
    );

    // The fee of another shop is no fee either.
    await expectRefusal(
      sendOrder(staff, fetchedOrder(shop, pickup, elsewhere.near)),
      409,
      'DELIVERY_CHANGED',
    );

    // The page of someone else, in the same browser.
    await expectRefusal(
      sendRequest({ ...staff, membership: owner.membership }),
      409,
      'SESSION_CHANGED',
    );

    expect(await stored(pickup.id)).toEqual(before);
    await save(staff, fetchedOrder(shop, pickup, near));
  });

  it('P10: lists what is open and what ended today, and no orders', async () => {
    const { shop, owner, staff, near } = await openPickupShop();
    const at = (day: number) => ({ pickupAt: `2099-12-${day}T08:00:00.000Z` });

    const late = await request(staff, at(22));
    const early = await request(staff, at(20));
    const ordered = await request(staff, at(21));
    const old = await request(staff, at(19));

    await takeStep(staff, 'arrival', late);

    const cancelled = await takeStep(staff, 'cancellation', old, {
      reason: 'No answer',
    });

    const listed = async () =>
      (await listPickups(staff)).map(({ reference, state }) => [
        reference,
        state,
      ]);

    const ticket: TicketBody = await save(
      staff,
      fetchedOrder(shop, ordered, near),
    );

    expect(await listed()).toEqual([
      [old.reference, 'cancelled'],
      [early.reference, 'requested'],
      [ordered.reference, 'ordered'],
      [late.reference, 'at_shop'],
    ]);

    await context.prisma.pickup.update({
      where: { id: cancelled.id },
      data: { endedAt: new Date(Date.now() - 2 * DAY) },
    });

    expect((await listed()).map(([reference]) => reference)).toEqual([
      early.reference,
      ordered.reference,
      late.reference,
    ]);

    const query = { membershipId: staff.membership.id };
    const counts = await staff.browser.get('/tickets/counts').query(query);

    expect(counts.body).toMatchObject({
      data: { unfinished: 1, overdue: 0, deliveries: 0 },
    });

    const list = await staff.browser
      .get('/tickets')
      .query({ ...query, list: 'unfinished' })
      .expect(200);

    expect(list.body).toMatchObject({
      data: [{ reference: ticket.reference }],
    });

    // The owner sees one order, and nobody's address.
    const overview = await owner.browser
      .get('/overview')
      .query({ membershipId: owner.membership.id })
      .expect(200);

    expect(overview.body).toMatchObject({
      data: { overdue: { total: 0 }, notDue: { total: 1 } },
    });

    expect(JSON.stringify(overview.body)).not.toMatch(/J-000|Melati/);
  });
});
