import { randomUUID } from 'node:crypto';
import {
  TICKET_REPOSITORY,
  type ITicketRepository,
} from '../src/database/interfaces';
import type {
  LineChangeKind,
  OperatingMode,
  StaffRole,
} from '../src/generated/prisma/client';
import {
  exampleOrder,
  useShopApp,
  type Staff,
  type TicketBody,
  type SignInPlace,
} from './shop-fixtures';

const TOTAL = 54_000;

describe('Full payment (e2e)', () => {
  const context = useShopApp();
  const { signInStaff, createShop, save } = context;

  /** Signs in counter staff, who save the Rp54,000 example. */
  async function setUp() {
    const shop = await createShop();
    const staff = await signInStaff(shop);
    const ticket = await save(staff, exampleOrder(shop));

    return { shop, staff, ticket };
  }

  function pay(
    { browser, membership }: Staff,
    { id }: Pick<TicketBody, 'id'>,
    changes: object = {},
  ) {
    return browser.post(`/tickets/${id}/payment`).send({
      actionId: randomUUID(),
      membershipId: membership.id,
      amountIdr: TOTAL,
      method: 'cash',
      ...changes,
    });
  }

  async function reload(
    { browser }: Staff,
    { reference }: TicketBody,
  ): Promise<TicketBody> {
    const response = await browser
      .get(`/tickets/by-reference/${reference}`)
      .expect(200);

    return (response.body as { data: TicketBody }).data;
  }

  /** The ticket's payments and payment actions in the database. */
  async function countPayments({ id: ticketId }: TicketBody) {
    const { payment, action } = context.prisma;

    return {
      payments: await payment.count({ where: { ticketId } }),
      actions: await action.count({ where: { ticketId, kind: 'ticket.pay' } }),
    };
  }

  const ONE = { payments: 1, actions: 1 };
  const NONE = { payments: 0, actions: 0 };

  it('shows the amount, staff member and time, whatever the progress', async () => {
    const { staff, ticket } = await setUp();
    const actionId = randomUUID();

    expect(ticket).toMatchObject({ payment: null, status: 'received' });

    const response = await pay(staff, ticket, { actionId }).expect(200);
    const paid = (response.body as { data: TicketBody }).data;

    expect(paid).toEqual({
      ...ticket,
      payment: {
        actionId,
        amountIdr: TOTAL,
        method: 'cash',
        hasPhoto: false,
        missingPhotoReason: null,
        staffName: 'Staff',
        recordedAt: expect.any(String) as string,
      },
    });

    expect(Date.parse(paid.payment?.recordedAt ?? '')).toBeGreaterThan(
      (
        await context.prisma.ticket.findUniqueOrThrow({
          where: { id: ticket.id },
        })
      ).intakeAt.getTime(),
    );

    await expect(reload(staff, ticket)).resolves.toEqual(paid);
    await expect(countPayments(ticket)).resolves.toEqual(ONE);

    const found = await staff.browser.get(`/actions/${actionId}`).expect(200);

    expect(found.body).toEqual({
      data: { actionId, kind: 'ticket.pay', ticket: paid },
    });
  });

  it('is unchanged by later work on the ticket', async () => {
    const { shop, staff, ticket } = await setUp();
    const { browser, membership } = await signInStaff(shop, ['processing']);

    await pay(staff, ticket).expect(200);

    const { payment } = await reload(staff, ticket);
    const changes: LineChangeKind[] = ['start', 'finish', 'reopen'];

    for (const [index, change] of changes.entries()) {
      const response = await browser
        .post(`/tickets/${ticket.id}/lines/${ticket.lines[0]?.id}/progress`)
        .send({
          actionId: randomUUID(),
          membershipId: membership.id,
          change,
          expectedRevision: index + 1,
          reason: 'Still damp',
        })
        .expect(200);

      expect(response.body).toMatchObject({ data: { payment } });
    }

    expect(payment).not.toBeNull();
  });

  describe('more than one attempt', () => {
    it('records one of several payments sent together', async () => {
      const { shop, staff, ticket } = await setUp();
      const colleague = await signInStaff(shop);

      const responses = await Promise.all(
        [staff, colleague, staff, colleague].map((person) =>
          pay(person, ticket),
        ),
      );

      const refused = responses.filter(({ status }) => status !== 200);

      expect(refused).toHaveLength(3);

      for (const { status, body } of refused) {
        expect(status).toBe(409);
        expect(body).toMatchObject({ error: { code: 'ALREADY_PAID' } });
      }

      await expect(countPayments(ticket)).resolves.toEqual(ONE);
    });

    it('answers every copy of one request with the same payment', async () => {
      const { staff, ticket } = await setUp();
      const actionId = randomUUID();

      const responses = await Promise.all(
        Array.from({ length: 5 }, () =>
          pay(staff, ticket, { actionId }).expect(200),
        ),
      );

      for (const { body } of responses) {
        expect(body).toEqual(responses[0]?.body);
      }

      await expect(countPayments(ticket)).resolves.toEqual(ONE);
    });

    it('refuses a used action ID for another ticket', async () => {
      const { shop, staff, ticket } = await setUp();
      const other = await save(staff, exampleOrder(shop));
      const actionId = randomUUID();

      await pay(staff, ticket, { actionId }).expect(200);

      const response = await pay(staff, other, { actionId }).expect(409);

      expect(response.body).toMatchObject({
        error: {
          code: 'ACTION_CONTENT_MISMATCH',
          details: { reference: ticket.reference },
        },
      });

      await expect(countPayments(other)).resolves.toEqual(NONE);
    });

    it('refuses the action ID that saved the ticket', async () => {
      const { shop, staff } = await setUp();
      const order = exampleOrder(shop);
      const ticket = await save(staff, order);

      const response = await pay(staff, ticket, {
        actionId: order.actionId,
      }).expect(409);

      expect(response.body).toMatchObject({
        error: { code: 'ACTION_CONTENT_MISMATCH' },
      });

      await expect(countPayments(ticket)).resolves.toEqual(NONE);
    });
  });

  it.each([
    ['too little', TOTAL - 1],
    ['too much', TOTAL + 1],
    ['nothing', 0],
    ['no amount', undefined],
    ['a fraction', TOTAL + 0.5],
    ['text', 'Rp54,000'],
  ])('refuses %s', async (_, amountIdr) => {
    const { staff, ticket } = await setUp();
    const response = await pay(staff, ticket, { amountIdr }).expect(400);

    expect(response.body).toMatchObject({ error: { code: 'BAD_REQUEST' } });
    await expect(countPayments(ticket)).resolves.toEqual(NONE);
  });

  it('records Rp0 for a ticket whose total rounds to nothing', async () => {
    const { shop, staff } = await setUp();

    const { serviceId } = await context.prisma.rate.findFirstOrThrow({
      where: { shopId: shop.shop.id, service: { unit: 'kg' } },
    });

    // The example's rates are too high for this, so the total is set directly.
    const ticket = await save(staff, {
      ...exampleOrder(shop),
      lines: [{ serviceId, quantity: 1 }],
    });

    await context.prisma.ticket.update({
      where: { id: ticket.id },
      data: { totalIdr: 0 },
    });

    const response = await pay(staff, ticket, { amountIdr: 0 }).expect(200);

    expect(response.body).toMatchObject({
      data: { payment: { amountIdr: 0 } },
    });
  });

  describe('access', () => {
    async function expectRefusal(
      staff: Staff,
      ticket: TicketBody,
      status: number,
      code: string,
      changes: object = {},
    ) {
      const response = await pay(staff, ticket, changes).expect(status);

      expect(response.body).toMatchObject({ error: { code } });
    }

    it.each<[string, StaffRole[], SignInPlace]>([
      ['processing-only staff', ['processing'], 'shop'],
      ['an owner without the counter role', ['owner'], 'shop'],
      ['a remote owner', ['owner', 'counter'], 'remote'],
      [
        'someone elsewhere with only a password',
        ['counter'],
        'password only elsewhere',
      ],
    ])('refuses %s', async (_, roles, kind) => {
      const { shop, ticket } = await setUp();
      const staff = await signInStaff(shop, roles, kind);

      await expectRefusal(staff, ticket, 403, 'FORBIDDEN');
      await expect(countPayments(ticket)).resolves.toEqual(NONE);
    });

    it('refuses an expired session', async () => {
      const { staff, ticket } = await setUp();

      await context.prisma.session.update({
        where: { id: staff.sessionId },
        data: { expiresAt: new Date('2020-01-01T00:00:00Z') },
      });

      await expectRefusal(staff, ticket, 401, 'UNAUTHORIZED');
      await expect(countPayments(ticket)).resolves.toEqual(NONE);
    });

    it('stops as soon as the membership is inactive', async () => {
      const { staff, ticket } = await setUp();

      await context.prisma.membership.update({
        where: { id: staff.membership.id },
        data: { active: false },
      });

      await expectRefusal(staff, ticket, 403, 'FORBIDDEN');
      await expect(countPayments(ticket)).resolves.toEqual(NONE);
    });

    it('refuses a repeat by processing-only staff', async () => {
      const { shop, staff, ticket } = await setUp();
      const actionId = randomUUID();
      const processing = await signInStaff(shop, ['processing']);

      await pay(staff, ticket, { actionId }).expect(200);

      await expectRefusal(processing, ticket, 403, 'FORBIDDEN', { actionId });
    });

    it.each([
      ['another provider', false],
      ['the same provider', true],
    ])('hides a ticket from another shop of %s', async (_, isSameProvider) => {
      const { shop, staff, ticket } = await setUp();
      const actionId = randomUUID();

      const stranger = await signInStaff(
        await createShop(isSameProvider ? shop.shop.providerId : undefined),
      );

      await expectRefusal(stranger, ticket, 404, 'NOT_FOUND');
      await expect(countPayments(ticket)).resolves.toEqual(NONE);

      await pay(staff, ticket, { actionId }).expect(200);
      await expectRefusal(stranger, ticket, 404, 'NOT_FOUND', { actionId });
      await stranger.browser.get(`/actions/${actionId}`).expect(404);
    });

    it("records nothing from a colleague's page", async () => {
      const { shop, staff, ticket } = await setUp();
      const { browser } = await signInStaff(shop);

      // Both pages share the browser, so its session is now the colleague's.
      await expectRefusal(
        { ...staff, browser },
        ticket,
        409,
        'SESSION_CHANGED',
      );

      await expect(countPayments(ticket)).resolves.toEqual(NONE);
    });

    it.each<OperatingMode>(['mobile', 'hybrid'])(
      'refuses the server as the authority of a %s shop',
      async (operatingMode) => {
        const shop = await createShop(undefined, operatingMode);
        const staff = await signInStaff(shop);
        const ticket = await save(staff, exampleOrder(shop));

        const session = await staff.browser.get('/shop-session').expect(200);

        expect(session.body).toMatchObject({
          data: { shop: { operatingMode } },
        });

        await expectRefusal(staff, ticket, 403, 'FORBIDDEN');
        await expect(countPayments(ticket)).resolves.toEqual(NONE);
      },
    );
  });

  it('leaves nothing behind when saving fails halfway', async () => {
    const { shop, staff, ticket } = await setUp();
    const scope = { providerId: shop.shop.providerId, shopId: shop.shop.id };
    const repository = context.app.get<ITicketRepository>(TICKET_REPOSITORY);

    const failedPayment = repository.runTicketChange(async (change) => {
      await change.savePayment(scope, {
        ticketId: ticket.id,
        amountIdr: TOTAL,
        method: 'cash',
        photo: null,
        missingPhotoReason: null,
        recordedAt: new Date(),
        action: {
          actionId: randomUUID(),
          kind: 'ticket.pay',
          fingerprint: 'test',
          membershipId: staff.membership.id,
          sessionId: staff.sessionId,
        },
      });

      throw new Error('The database went away');
    });

    await expect(failedPayment).rejects.toThrow('The database went away');
    await expect(reload(staff, ticket)).resolves.toEqual(ticket);
    await expect(countPayments(ticket)).resolves.toEqual(NONE);
  });

  it('is limited to one per ticket by the database itself', async () => {
    const { shop, staff, ticket } = await setUp();
    const scope = { providerId: shop.shop.providerId, shopId: shop.shop.id };
    const repository = context.app.get<ITicketRepository>(TICKET_REPOSITORY);

    await pay(staff, ticket).expect(200);

    // Skips the service, and so its check.
    const second = repository.runTicketChange((change) =>
      change.savePayment(scope, {
        ticketId: ticket.id,
        amountIdr: TOTAL,
        method: 'cash',
        photo: null,
        missingPhotoReason: null,
        recordedAt: new Date(),
        action: {
          actionId: randomUUID(),
          kind: 'ticket.pay',
          fingerprint: 'test',
          membershipId: staff.membership.id,
          sessionId: staff.sessionId,
        },
      }),
    );

    await expect(second).rejects.toMatchObject({ code: 'P2002' });
    await expect(countPayments(ticket)).resolves.toEqual(ONE);
  });
});
