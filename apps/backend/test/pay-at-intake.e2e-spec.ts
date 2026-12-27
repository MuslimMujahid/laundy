import { randomUUID } from 'node:crypto';
import {
  TICKET_REPOSITORY,
  type ITicketRepository,
} from '../src/database/interfaces';
import type { OperatingMode, StaffRole } from '../src/generated/prisma/client';
import type { TrialShop } from '../scripts/trial-shop';
import { newPhoto, openBucket } from './photo-steps';
import {
  exampleOrder,
  useShopApp,
  type SignInPlace,
  type Staff,
  type TicketBody,
} from './shop-fixtures';
import { ticketSteps } from './ticket-steps';

const PRICE = 54_000;
const CASH = { amountIdr: PRICE, method: 'cash' };

describe('Paying when the order is taken in (e2e)', () => {
  const context = useShopApp();
  const { signInStaff, createShop, save } = context;
  const { finishDirectly, collect, reload } = ticketSteps(context);
  const bucket = openBucket();

  afterAll(() => bucket.close());

  async function setUp() {
    const shop = await createShop();

    return { shop, staff: await signInStaff(shop), shopId: shop.shop.id };
  }

  const send = ({ browser, membership }: Staff, order: object) =>
    browser.post('/tickets').send({ membershipId: membership.id, ...order });

  /** What the database holds for this shop. */
  async function stored({ shop: { id: shopId } }: TrialShop) {
    const { ticket, payment, action } = context.prisma;
    const where = { shopId };

    return {
      tickets: await ticket.count({ where }),
      payments: await payment.count({ where }),
      actions: await action.count({ where }),
    };
  }

  const NOTHING = { tickets: 0, payments: 0, actions: 0 };
  const PAID_ONE = { tickets: 1, payments: 1, actions: 1 };

  it('A1: saves the ticket and its payment as one action', async () => {
    const { shop, staff } = await setUp();
    const order = exampleOrder(shop);
    const ticket = await save(staff, { ...order, payment: CASH });

    expect(ticket).toMatchObject({ totalIdr: PRICE, status: 'received' });

    expect(ticket.payment).toEqual({
      actionId: order.actionId,
      amountIdr: PRICE,
      method: 'cash',
      hasPhoto: false,
      missingPhotoReason: null,
      staffName: 'Staff',
      recordedAt: (ticket as TicketBody & { intakeAt: string }).intakeAt,
    });

    await expect(reload(staff, ticket)).resolves.toEqual(ticket);
    await expect(stored(shop)).resolves.toEqual(PAID_ONE);

    const owner = await signInStaff(shop, ['owner']);

    const day = await owner.browser
      .get('/payments/daily')
      .query({ membershipId: owner.membership.id })
      .expect(200);

    expect(day.body).toMatchObject({
      data: {
        total: { count: 1, amountIdr: PRICE },
        payments: [{ reference: ticket.reference, isFromCheck: false }],
      },
    });
  });

  it('A2: leaves an order unpaid when nobody says that it is paid', async () => {
    const { shop, staff } = await setUp();
    const ticket = await save(staff, exampleOrder(shop));

    expect(ticket.payment).toBeNull();
    await expect(stored(shop)).resolves.toEqual({ ...PAID_ONE, payments: 0 });
  });

  it('A3: hands a paid order over once, and takes no second payment', async () => {
    const { shop, staff } = await setUp();
    const saved = await save(staff, { ...exampleOrder(shop), payment: CASH });

    const second = await staff.browser
      .post(`/tickets/${saved.id}/payment`)
      .send({
        actionId: randomUUID(),
        membershipId: staff.membership.id,
        ...CASH,
      })
      .expect(409);

    expect(second.body).toMatchObject({ error: { code: 'ALREADY_PAID' } });

    await finishDirectly(saved, []);
    await collect(staff, saved).expect(200);
    await collect(staff, saved).expect(409);
  });

  it('A4: keeps the photo of a payment without cash', async () => {
    const { shop, staff, shopId } = await setUp();
    const photo = newPhoto();

    const { payment } = await save(staff, {
      ...exampleOrder(shop),
      payment: {
        amountIdr: PRICE,
        method: 'qris',
        photo: photo.toString('base64'),
      },
    });

    expect(payment).toMatchObject({ method: 'qris', hasPhoto: true });
    await expect(bucket.list(shopId)).resolves.toHaveLength(1);

    const shown = await staff.browser
      .get(`/payments/${payment?.actionId}/photo`)
      .query({ membershipId: staff.membership.id })
      .expect(200);

    expect(shown.body).toMatchObject({
      data: { jpeg: photo.toString('base64') },
    });
  });

  it('A5: saves neither of them when the payment is wrong', async () => {
    const { shop, staff, shopId } = await setUp();
    const photo = newPhoto().toString('base64');

    for (const payment of [
      { ...CASH, amountIdr: PRICE - 1 },
      { ...CASH, amountIdr: undefined },
      { ...CASH, amountIdr: `${PRICE}` },
      { ...CASH, method: undefined },
      { ...CASH, method: 'card' },
      { ...CASH, photo },
      { amountIdr: PRICE, method: 'qris' },
      { amountIdr: PRICE, method: 'qris', missingPhotoReason: ' ' },
      { amountIdr: PRICE, method: 'qris', photo: 'bm8=' },
      { amountIdr: 1, method: 'qris', photo },
      'cash',
      [CASH],
    ]) {
      const response = await send(staff, { ...exampleOrder(shop), payment });

      expect([payment, response.status]).toEqual([payment, 400]);
    }

    await expect(stored(shop)).resolves.toEqual(NOTHING);
    await expect(bucket.list(shopId)).resolves.toEqual([]);
  });

  it('A6: counts once, however often and however late it is sent', async () => {
    const { shop, staff, shopId } = await setUp();

    const order = {
      ...exampleOrder(shop),
      payment: {
        amountIdr: PRICE,
        method: 'transfer',
        photo: newPhoto().toString('base64'),
      },
    };

    const [first, ...others] = await Promise.all(
      [1, 2, 3].map(() => save(staff, order)),
    );

    expect(others).toEqual([first, first]);

    for (const payment of [
      undefined,
      CASH,
      { ...order.payment, method: 'qris' },
      { ...order.payment, photo: newPhoto().toString('base64') },
      { ...order.payment, photo: undefined, missingPhotoReason: 'Broken' },
    ]) {
      const response = await send(staff, { ...order, payment }).expect(409);

      expect(response.body).toMatchObject({
        error: {
          code: 'ACTION_CONTENT_MISMATCH',
          details: { reference: first?.reference },
        },
      });
    }

    // The rates may have changed by the time a lost request is sent again.
    await context.prisma.rateList.updateMany({
      where: { shopId },
      data: { version: 2 },
    });

    await expect(save(staff, order)).resolves.toEqual(first);
    await expect(stored(shop)).resolves.toEqual(PAID_ONE);
    await expect(bucket.list(shopId)).resolves.toHaveLength(1);

    const looked = await staff.browser
      .get(`/actions/${order.actionId}`)
      .expect(200);

    expect(looked.body).toMatchObject({
      data: { kind: 'ticket.create', ticket: { payment: first?.payment } },
    });
  });

  it('A7: refuses the old price, with no trace of the payment', async () => {
    const { shop, staff, shopId } = await setUp();

    await context.prisma.rateList.updateMany({
      where: { shopId },
      data: { version: 2 },
    });

    const response = await send(staff, {
      ...exampleOrder(shop),
      payment: {
        amountIdr: PRICE,
        method: 'qris',
        photo: newPhoto().toString('base64'),
      },
    }).expect(409);

    expect(response.body).toMatchObject({ error: { code: 'RATES_CHANGED' } });
    await expect(stored(shop)).resolves.toEqual(NOTHING);
    await expect(bucket.list(shopId)).resolves.toEqual([]);
  });

  it('is only for counter staff at the shop, and stores no photo for others', async () => {
    const { shop, staff, shopId } = await setUp();

    const payment = {
      amountIdr: PRICE,
      method: 'qris',
      photo: newPhoto().toString('base64'),
    };

    for (const [roles, place] of [
      [['processing'], 'shop'],
      [['owner'], 'shop'],
      [['owner', 'counter'], 'remote'],
    ] satisfies [StaffRole[], SignInPlace][]) {
      const other = await signInStaff(shop, roles, place);

      await send(other, { ...exampleOrder(shop), payment }).expect(403);
    }

    await send(staff, {
      ...exampleOrder(shop),
      membershipId: randomUUID(),
      payment,
    }).expect(409);

    await context.prisma.session.update({
      where: { id: staff.sessionId },
      data: { expiresAt: new Date('2020-01-01T00:00:00Z') },
    });

    await send(staff, { ...exampleOrder(shop), payment }).expect(401);

    await expect(stored(shop)).resolves.toEqual(NOTHING);
    await expect(bucket.list(shopId)).resolves.toEqual([]);
  });

  it.each<OperatingMode>(['mobile', 'hybrid'])(
    'refuses the server as the authority of a %s shop, but takes the order',
    async (operatingMode) => {
      const shop = await createShop(undefined, operatingMode);
      const staff = await signInStaff(shop);
      const order = exampleOrder(shop);

      await send(staff, { ...order, payment: CASH }).expect(403);
      await expect(stored(shop)).resolves.toEqual(NOTHING);

      await send(staff, order).expect(201);
    },
  );

  it('keeps no ticket when its payment fails halfway', async () => {
    const { shop, staff } = await setUp();
    const { providerId, id: shopId } = shop.shop;
    const { serviceIds } = shop;

    const rate = await context.prisma.rate.findFirstOrThrow({
      where: { shopId, serviceId: serviceIds.bedCover },
    });

    const attempt = context.app
      .get<ITicketRepository>(TICKET_REPOSITORY)
      .runIntake((intake) =>
        intake.createTicket(
          { providerId, shopId },
          {
            customerName: 'Ibu Sari',
            customerPhone: null,
            whatsappUpdates: false,
            customerPhoneDigits: null,
            intakeAt: new Date(),
            promisedAt: new Date('2099-12-28T07:00:00Z'),
            timeZone: 'Asia/Jakarta',
            promoId: null,
            discountIdr: 0,
            delivery: null,
            deliveryFeeId: null,
            pickupId: null,
            totalIdr: 25_000,
            lines: [
              {
                rateId: rate.id,
                serviceId: serviceIds.bedCover,
                label: 'Bed Cover',
                unit: 'piece',
                quantity: 1,
                unitPriceIdr: 25_000,
                amountIdr: 25_000,
              },
            ],
            // The database refuses QRIS with neither a photo nor a reason.
            payment: {
              amountIdr: 25_000,
              method: 'qris',
              photo: null,
              missingPhotoReason: null,
            },
            action: {
              actionId: randomUUID(),
              kind: 'ticket.create',
              fingerprint: 'test',
              membershipId: staff.membership.id,
              sessionId: staff.sessionId,
            },
          },
        ),
      );

    await expect(attempt).rejects.toThrow('payment_evidence_check');
    await expect(stored(shop)).resolves.toEqual(NOTHING);
  });
});
