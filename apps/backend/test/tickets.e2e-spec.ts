import { randomUUID } from 'node:crypto';
import { addRateList, type TrialShop } from '../scripts/trial-shop';
import {
  TICKET_REPOSITORY,
  type ITicketRepository,
} from '../src/database/interfaces';
import type { StaffRole } from '../src/generated/prisma/client';
import {
  exampleOrder,
  useShopApp,
  type Staff,
  type SignInPlace,
} from './shop-fixtures';

describe('Ticket intake (e2e)', () => {
  const context = useShopApp();
  const { signInAs, signInStaff, createShop, save } = context;

  async function expectRefusal(
    staff: Staff,
    order: object,
    status: number,
    code: string,
  ): Promise<void> {
    const response = await staff.browser
      .post('/tickets')
      .send({ membershipId: staff.membership.id, ...order })
      .expect(status);

    expect(response.body).toMatchObject({ error: { code } });
  }

  async function countRecords({ shop }: TrialShop) {
    const where = { shopId: shop.id };

    return {
      tickets: await context.prisma.ticket.count({ where }),
      lines: await context.prisma.ticketLine.count({ where }),
      actions: await context.prisma.action.count({ where }),
    };
  }

  const NOTHING = { tickets: 0, lines: 0, actions: 0 };
  const ONE_EXAMPLE = { tickets: 1, lines: 3, actions: 1 };

  describe('saving a ticket', () => {
    it('prices the example at Rp54,000 and gives it a reference', async () => {
      const shop = await createShop();
      const staff = await signInStaff(shop);

      const ticket = await save(staff, exampleOrder(shop));

      expect(ticket).toMatchObject({
        reference: 'W-0001',
        customerName: 'Ibu Sari',
        customerPhone: null,
        promisedAt: '2099-12-28T07:00:00.000Z',
        timeZone: 'Asia/Jakarta',
        discount: null,
        totalIdr: 54_000,
        lines: [
          { label: 'Cuci Setrika', amountIdr: 21_000 },
          { label: 'Bed Cover', amountIdr: 25_000 },
          { label: 'Setrika Saja', amountIdr: 8000 },
        ],
      });

      await expect(countRecords(shop)).resolves.toEqual(ONE_EXAMPLE);
    });

    it('is found again by its reference in lowercase', async () => {
      const shop = await createShop();
      const staff = await signInStaff(shop);
      const ticket = await save(staff, exampleOrder(shop));

      const response = await staff.browser
        .get('/tickets/by-reference/%20w-0001%20')
        .expect(200)
        .expect('Cache-Control', 'no-store');

      expect(response.body).toEqual({ data: ticket });
    });

    it('gives two customers with the same name different tickets', async () => {
      const shop = await createShop();
      const staff = await signInStaff(shop);

      const first = await save(staff, exampleOrder(shop));
      const second = await save(staff, exampleOrder(shop));

      expect([first.reference, second.reference]).toEqual(['W-0001', 'W-0002']);
    });

    it('ignores a price sent by the browser', async () => {
      const shop = await createShop();
      const staff = await signInStaff(shop);
      const order = exampleOrder(shop);

      const ticket = await save(staff, {
        ...order,
        totalIdr: 1,
        lines: order.lines.map((line) => ({ ...line, amountIdr: 1 })),
      });

      expect(ticket.totalIdr).toBe(54_000);
    });

    it('treats a blank phone number as none and trims the name', async () => {
      const shop = await createShop();
      const staff = await signInStaff(shop);

      const ticket = await save(staff, {
        ...exampleOrder(shop),
        customerName: '  Ibu Sari ',
        customerPhone: '  ',
      });

      expect(ticket).toMatchObject({
        customerName: 'Ibu Sari',
        customerPhone: null,
      });
    });
  });

  describe('a rate change', () => {
    it('leaves a saved ticket alone and applies to the next one', async () => {
      const shop = await createShop();
      const staff = await signInStaff(shop);
      const { reference } = await save(staff, exampleOrder(shop));

      await addRateList(context.prisma, shop, 2, { cuciSetrika: 8000 });

      const oldTicket = await staff.browser
        .get(`/tickets/by-reference/${reference}`)
        .expect(200);

      const newTicket = await save(staff, {
        ...exampleOrder(shop),
        rateListVersion: 2,
      });

      expect(oldTicket.body).toMatchObject({
        data: { totalIdr: 54_000, lines: [{ unitPriceIdr: 7000 }, {}, {}] },
      });

      expect(newTicket.totalIdr).toBe(57_000);
    });

    it('refuses a quote made with the old rates', async () => {
      const shop = await createShop();
      const staff = await signInStaff(shop);

      await addRateList(context.prisma, shop, 2, { cuciSetrika: 8000 });
      await expectRefusal(staff, exampleOrder(shop), 409, 'RATES_CHANGED');
      await expect(countRecords(shop)).resolves.toEqual(NOTHING);
    });
  });

  describe('invalid input', () => {
    it.each<[string, (order: ReturnType<typeof exampleOrder>) => object]>([
      ['a blank name', () => ({ customerName: '   ' })],
      ['no lines', () => ({ lines: [] })],
      ['a zero quantity', withQuantity(0)],
      ['a negative quantity', withQuantity(-1)],
      ['a quantity finer than 0.01 kg', withQuantity(100.5)],
      ['a promise in the past', () => ({ promisedAt: '2020-01-01T00:00:00Z' })],
      [
        'a promise at no UTC offset',
        () => ({ promisedAt: '2099-12-28T14:00' }),
      ],
      [
        'a promise as a week date',
        () => ({ promisedAt: '2099-W52-1T10:00:00Z' }),
      ],
      ['a line inside a list', ({ lines }) => ({ lines: [lines] })],
      ['a NUL character in the name', () => ({ customerName: 'Sari\0' })],
      ['a missing action ID', () => ({ actionId: undefined })],
    ])('saves nothing for %s', async (_, change) => {
      const shop = await createShop();
      const staff = await signInStaff(shop);
      const order = exampleOrder(shop);

      await expectRefusal(
        staff,
        { ...order, ...change(order) },
        400,
        'BAD_REQUEST',
      );

      await expect(countRecords(shop)).resolves.toEqual(NOTHING);
    });

    function withQuantity(quantity: number) {
      return ({ lines }: ReturnType<typeof exampleOrder>) => ({
        lines: [{ ...lines[0], quantity }],
      });
    }

    it('saves nothing for an amount too large to store', async () => {
      const shop = await createShop();
      const staff = await signInStaff(shop);

      await addRateList(context.prisma, shop, 2, { bedCover: 2_000_000_000 });

      const order = {
        ...exampleOrder(shop),
        rateListVersion: 2,
        lines: [{ serviceId: shop.serviceIds.bedCover, quantity: 2 }],
      };

      await expectRefusal(staff, order, 400, 'BAD_REQUEST');
      await expect(countRecords(shop)).resolves.toEqual(NOTHING);
    });
  });

  describe('access', () => {
    it.each<[string, StaffRole[], SignInPlace]>([
      ['processing-only staff', ['processing'], 'shop'],
      ['an owner without the counter role', ['owner'], 'shop'],
      ['a remote owner with the counter role', ['owner', 'counter'], 'remote'],
    ])('refuses intake by %s', async (_, roles, context) => {
      const shop = await createShop();
      const staff = await signInStaff(shop, roles, context);

      await expectRefusal(staff, exampleOrder(shop), 403, 'FORBIDDEN');
      await expect(countRecords(shop)).resolves.toEqual(NOTHING);
    });

    it('lets processing staff look a ticket up', async () => {
      const shop = await createShop();
      const processing = await signInStaff(shop, ['processing']);

      await save(await signInStaff(shop), exampleOrder(shop));

      await processing.browser.get('/tickets/by-reference/W-0001').expect(200);
    });

    it('has no way to change a saved ticket', async () => {
      const shop = await createShop();
      const counter = await signInStaff(shop);
      const owner = await signInStaff(shop, ['owner', 'counter'], 'remote');
      const ticket = await save(counter, exampleOrder(shop));
      const path = `/tickets/${ticket.id}`;

      await owner.browser.patch(path).send({ totalIdr: 1 }).expect(404);
      await owner.browser.put(path).send({ totalIdr: 1 }).expect(404);
      await owner.browser.delete(path).expect(404);

      const response = await counter.browser.get(
        '/tickets/by-reference/W-0001',
      );

      expect(response.body).toEqual({ data: ticket });
    });

    it("hides another shop's ticket and action", async () => {
      const shopA = await createShop();
      const order = exampleOrder(shopA);

      await save(await signInStaff(shopA), order);

      const { browser } = await signInStaff(await createShop());

      const notFound = (message: string) => ({
        error: { code: 'NOT_FOUND', message, details: {} },
      });

      await browser
        .get('/tickets/by-reference/W-0001')
        .expect(404, notFound('No ticket has this reference'));

      await browser
        .get(`/actions/${order.actionId}`)
        .expect(404, notFound('No saved action has this ID'));
    });

    it("refuses another shop's service", async () => {
      const shopA = await createShop();
      const shopB = await createShop();
      const staff = await signInStaff(shopB);

      await expectRefusal(staff, exampleOrder(shopA), 400, 'BAD_REQUEST');
      await expect(countRecords(shopB)).resolves.toEqual(NOTHING);
    });

    it.each(['no membership', 'no session context'])(
      'refuses every shop endpoint to an account with %s',
      async (missing) => {
        const shop = await createShop();

        const { browser } =
          missing === 'no membership'
            ? await signInAs('Nobody')
            : await signInStaff(shop, ['counter'], 'password only elsewhere');

        await browser.get('/shop-session').expect(403);
        await browser.get('/rates/current').expect(403);

        await browser
          .post('/tickets')
          .send({ membershipId: randomUUID(), ...exampleOrder(shop) })
          .expect(403);

        await browser.get('/tickets/by-reference/W-0001').expect(403);
        await browser.get(`/actions/${randomUUID()}`).expect(403);
      },
    );

    it('stops as soon as the membership is inactive', async () => {
      const shop = await createShop();
      const staff = await signInStaff(shop);

      await staff.browser.get('/shop-session').expect(200);

      await context.prisma.membership.update({
        where: { id: staff.membership.id },
        data: { active: false },
      });

      await expectRefusal(staff, exampleOrder(shop), 403, 'FORBIDDEN');
      await expect(countRecords(shop)).resolves.toEqual(NOTHING);
    });

    it("saves nothing from a colleague's page", async () => {
      const shop = await createShop();
      const colleague = await signInStaff(shop);
      const { browser } = await signInStaff(shop);

      await expectRefusal(
        { ...colleague, browser },
        exampleOrder(shop),
        409,
        'SESSION_CHANGED',
      );

      await expect(countRecords(shop)).resolves.toEqual(NOTHING);
    });

    it('refuses an expired session', async () => {
      const shop = await createShop();
      const staff = await signInStaff(shop);

      await context.prisma.session.update({
        where: { id: staff.sessionId },
        data: { expiresAt: new Date('2020-01-01T00:00:00Z') },
      });

      await expectRefusal(staff, exampleOrder(shop), 401, 'UNAUTHORIZED');
      await expect(countRecords(shop)).resolves.toEqual(NOTHING);
    });

    it('describes the shop session and its current rates', async () => {
      const shop = await createShop();
      const { browser, membership } = await signInStaff(shop);

      const { user } = await context.prisma.membership.findUniqueOrThrow({
        where: { id: membership.id },
        include: { user: true },
      });

      const session = await browser.get('/shop-session').expect(200);
      const rates = await browser.get('/rates/current').expect(200);

      expect(session.body).toEqual({
        data: {
          shop: {
            id: shop.shop.id,
            name: shop.shop.name,
            timeZone: 'Asia/Jakarta',
            operatingMode: 'web',
            sendsWhatsapp: false,
            offersDelivery: false,
            offersPickup: false,
            hasOpenPickups: false,
            language: 'id',
          },
          membershipId: membership.id,
          staffName: user.name,
          roles: ['counter'],
          context: 'shop',
          computerName: 'Counter',
          idleMinutes: 30,
          secondFactor: false,
          recoveries: [],
        },
      });

      expect(rates.body).toMatchObject({
        data: {
          version: 1,
          services: [
            { label: 'Bed Cover', unit: 'piece', amountIdr: 25_000 },
            { label: 'Cuci Setrika', unit: 'kg', amountIdr: 7000 },
            { label: 'Setrika Saja', unit: 'kg', amountIdr: 4000 },
          ],
        },
      });
    });
  });

  describe('repeating a save', () => {
    it('finds the saved ticket by its action ID', async () => {
      const shop = await createShop();
      const staff = await signInStaff(shop);
      const order = exampleOrder(shop);
      const ticket = await save(staff, order);

      const response = await staff.browser
        .get(`/actions/${order.actionId}`)
        .expect(200);

      expect(response.body).toEqual({
        data: { actionId: order.actionId, kind: 'ticket.create', ticket },
      });
    });

    it('returns the original ticket after the rates change', async () => {
      const shop = await createShop();
      const staff = await signInStaff(shop);
      const order = exampleOrder(shop);
      const ticket = await save(staff, order);

      await addRateList(context.prisma, shop, 2, { cuciSetrika: 8000 });

      await expect(save(staff, order)).resolves.toEqual(ticket);
      await expect(countRecords(shop)).resolves.toEqual(ONE_EXAMPLE);
    });

    it('returns the original ticket after its promise has passed', async () => {
      const shop = await createShop();
      const staff = await signInStaff(shop);

      const order = {
        ...exampleOrder(shop),
        promisedAt: new Date(Date.now() + 1500).toISOString(),
      };

      const ticket = await save(staff, order);

      while (Date.now() <= Date.parse(order.promisedAt)) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }

      await expect(save(staff, order)).resolves.toEqual(ticket);
    });

    it('refuses the same action ID with different content', async () => {
      const shop = await createShop();
      const staff = await signInStaff(shop);
      const order = exampleOrder(shop);
      const ticket = await save(staff, order);
      const [first, ...others] = order.lines;

      const response = await staff.browser
        .post('/tickets')
        .send({
          ...order,
          membershipId: staff.membership.id,
          lines: [{ ...first, quantity: 400 }, ...others],
        })
        .expect(409);

      expect(response.body).toMatchObject({
        error: {
          code: 'ACTION_CONTENT_MISMATCH',
          details: { reference: ticket.reference },
        },
      });

      await expect(save(staff, order)).resolves.toEqual(ticket);
      await expect(countRecords(shop)).resolves.toEqual(ONE_EXAMPLE);
    });

    it('saves one ticket when repeats arrive at the same time', async () => {
      const shop = await createShop();
      const staff = await signInStaff(shop);
      const order = exampleOrder(shop);

      const tickets = await Promise.all(
        Array.from({ length: 5 }, () => save(staff, order)),
      );

      expect(new Set(tickets.map(({ reference }) => reference))).toEqual(
        new Set(['W-0001']),
      );

      await expect(countRecords(shop)).resolves.toEqual(ONE_EXAMPLE);
    });

    it('keeps action IDs of different shops apart', async () => {
      const shopA = await createShop();
      const shopB = await createShop();
      const order = exampleOrder(shopA);

      await save(await signInStaff(shopA), order);

      await save(await signInStaff(shopB), {
        ...exampleOrder(shopB),
        actionId: order.actionId,
      });

      await expect(countRecords(shopB)).resolves.toEqual(ONE_EXAMPLE);
    });
  });

  it('rolls everything back when a save fails halfway', async () => {
    const shop = await createShop();
    const staff = await signInStaff(shop);
    const scope = { providerId: shop.shop.providerId, shopId: shop.shop.id };
    const repository = context.app.get<ITicketRepository>(TICKET_REPOSITORY);

    // The ticket row is written first, then this line fails its foreign key.
    const failedSave = repository.runIntake((intake) =>
      intake.createTicket(scope, {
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
            serviceId: shop.serviceIds.bedCover,
            rateId: randomUUID(),
            label: 'Bed Cover',
            unit: 'piece',
            quantity: 1,
            unitPriceIdr: 25_000,
            amountIdr: 25_000,
          },
        ],
        payment: null,
        action: {
          actionId: randomUUID(),
          kind: 'ticket.create',
          fingerprint: 'test',
          membershipId: staff.membership.id,
          sessionId: staff.sessionId,
        },
      }),
    );

    await expect(failedSave).rejects.toMatchObject({ code: 'P2003' });
    await expect(countRecords(shop)).resolves.toEqual(NOTHING);

    await expect(save(staff, exampleOrder(shop))).resolves.toMatchObject({
      reference: 'W-0001',
    });
  });
});
