import { randomUUID } from 'node:crypto';
import {
  TICKET_REPOSITORY,
  type ITicketRepository,
} from '../src/database/interfaces';
import type {
  LineChangeKind,
  OperatingMode,
  SessionContextKind,
  StaffRole,
} from '../src/generated/prisma/client';
import {
  exampleOrder,
  useShopApp,
  type Staff,
  type TicketBody,
} from './shop-fixtures';

describe('Collection (e2e)', () => {
  const context = useShopApp();
  const { signInStaff, createShop, save } = context;

  type Preparation = {
    /** Services left in progress. By default every service is ready. */
    unfinished?: string[];
    isPaid?: boolean;
  };

  /** Signs in staff with both roles, who save, finish and pay the example. */
  async function setUp({ unfinished = [], isPaid = true }: Preparation = {}) {
    const shop = await createShop();
    const staff = await signInStaff(shop, ['counter', 'processing']);
    const saved = await save(staff, exampleOrder(shop));

    await finishDirectly(saved, unfinished);

    const ticket = isPaid
      ? await pay(staff, saved)
      : await reload(staff, saved);

    return { shop, staff, ticket };
  }

  /** Sets the progress without its history, which these tests don't need. */
  async function finishDirectly({ id }: TicketBody, unfinished: string[]) {
    const { ticket, ticketLine } = context.prisma;
    const readyAt = new Date();

    await context.prisma.$transaction([
      ticketLine.updateMany({
        where: { ticketId: id, label: { notIn: unfinished } },
        data: { progress: 'ready', revision: 3, completedAt: readyAt },
      }),
      ticketLine.updateMany({
        where: { ticketId: id, label: { in: unfinished } },
        data: { progress: 'in_progress', revision: 2 },
      }),
      ticket.update({
        where: { id },
        data: { readyAt: unfinished.length === 0 ? readyAt : null },
      }),
    ]);
  }

  function sendWork(
    { browser, membership }: Staff,
    ticket: TicketBody,
    label: string,
    change: LineChangeKind,
    actionId: string = randomUUID(),
  ) {
    const line = ticket.lines.find((each) => each.label === label);

    return browser
      .post(`/tickets/${ticket.id}/lines/${line?.id}/progress`)
      .send({
        actionId,
        membershipId: membership.id,
        change,
        expectedRevision: line?.revision,
        reason: 'Still damp',
      });
  }

  async function work(...change: Parameters<typeof sendWork>) {
    const response = await sendWork(...change).expect(200);

    return (response.body as { data: TicketBody }).data;
  }

  async function pay(
    { browser, membership }: Staff,
    { id, totalIdr }: TicketBody,
  ): Promise<TicketBody> {
    const response = await browser
      .post(`/tickets/${id}/payment`)
      .send({
        actionId: randomUUID(),
        membershipId: membership.id,
        amountIdr: totalIdr,
      })
      .expect(200);

    return (response.body as { data: TicketBody }).data;
  }

  function collect(
    { browser, membership }: Staff,
    { id }: Pick<TicketBody, 'id'>,
    actionId: string = randomUUID(),
  ) {
    return browser
      .post(`/tickets/${id}/collection`)
      .send({ actionId, membershipId: membership.id });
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

  /** What the database holds about this ticket's collection. */
  async function storedCollection({ id }: TicketBody) {
    const { collection, action, ticket } = context.prisma;

    return {
      collections: await collection.count({ where: { ticketId: id } }),
      actions: await action.count({
        where: { ticketId: id, kind: 'ticket.collect' },
      }),
      isMarked:
        (await ticket.findUniqueOrThrow({ where: { id } })).collectedAt !==
        null,
    };
  }

  const ONE = { collections: 1, actions: 1, isMarked: true };
  const NONE = { collections: 0, actions: 0, isMarked: false };

  async function expectRefusal(
    staff: Staff,
    ticket: TicketBody,
    status: number,
    code: string,
  ) {
    const response = await collect(staff, ticket).expect(status);

    expect(response.body).toMatchObject({ error: { code } });
  }

  it('shows who confirmed it and when, and changes nothing else', async () => {
    const { shop, staff, ticket } = await setUp();
    const colleague = await signInStaff(shop);
    const actionId = randomUUID();

    expect(ticket).toMatchObject({ status: 'ready', collection: null });

    const response = await collect(colleague, ticket, actionId).expect(200);

    const { isRepeat, ...collected } = (
      response.body as { data: TicketBody & { isRepeat: boolean } }
    ).data;

    expect(isRepeat).toBe(false);

    expect(collected).toEqual({
      ...ticket,
      status: 'collected',
      collection: {
        actionId,
        staffName: 'Staff',
        collectedAt: expect.any(String) as string,
      },
    });

    expect(Date.parse(collected.collection?.collectedAt ?? '')).toBeGreaterThan(
      Date.parse(ticket.payment?.recordedAt ?? ''),
    );

    await expect(reload(staff, ticket)).resolves.toEqual(collected);
    await expect(storedCollection(ticket)).resolves.toEqual(ONE);

    const found = await staff.browser.get(`/actions/${actionId}`).expect(200);

    expect(found.body).toEqual({
      data: { actionId, kind: 'ticket.collect', ticket: collected },
    });
  });

  it('leaves the lists but is still found', async () => {
    const { staff, ticket } = await setUp();
    const opened = { membershipId: staff.membership.id };

    await context.prisma.ticket.update({
      where: { id: ticket.id },
      data: {
        intakeAt: new Date('2026-01-02T02:00:00Z'),
        promisedAt: new Date('2026-01-05T07:00:00Z'),
      },
    });

    const totals = async () => {
      const counts: number[] = [];

      for (const list of ['unfinished', 'overdue', 'awaiting-collection']) {
        const response = await staff.browser
          .get('/tickets')
          .query({ ...opened, list })
          .expect(200);

        const page = response.body as { pagination: { total: number } };

        counts.push(page.pagination.total);
      }

      return counts;
    };

    await expect(totals()).resolves.toEqual([0, 0, 1]);

    const response = await collect(staff, ticket).expect(200);
    const { data: collected } = response.body as { data: TicketBody };

    await expect(totals()).resolves.toEqual([0, 0, 0]);

    const found = await staff.browser
      .post('/tickets/search')
      .send({ ...opened, query: 'sari' })
      .expect(200);

    expect(found.body).toMatchObject({
      data: [
        {
          reference: ticket.reference,
          status: 'collected',
          collectedAt: collected.collection?.collectedAt,
          isOverdue: false,
        },
      ],
      pagination: { total: 1 },
    });
  });

  describe('before it is allowed', () => {
    it.each([
      ['a paid ticket with unfinished work', true],
      ['an unpaid ticket with unfinished work', false],
    ])('refuses %s', async (_, isPaid) => {
      const { staff, ticket } = await setUp({
        unfinished: ['Bed Cover'],
        isPaid,
      });

      await expectRefusal(staff, ticket, 409, 'NOT_READY');
      await expect(storedCollection(ticket)).resolves.toEqual(NONE);
    });

    it('refuses a ready ticket until it is paid', async () => {
      const { staff, ticket } = await setUp({ isPaid: false });

      await expectRefusal(staff, ticket, 409, 'NOT_PAID');
      await expect(storedCollection(ticket)).resolves.toEqual(NONE);

      await pay(staff, ticket);
      await collect(staff, ticket).expect(200);
    });
  });

  describe('more than one attempt', () => {
    it('accepts one of several sent together', async () => {
      const { shop, staff, ticket } = await setUp();
      const colleague = await signInStaff(shop);

      const responses = await Promise.all(
        [staff, colleague, staff, colleague].map((person) =>
          collect(person, ticket),
        ),
      );

      const refused = responses.filter(({ status }) => status !== 200);

      expect(refused).toHaveLength(3);

      for (const { status, body } of refused) {
        expect(status).toBe(409);
        expect(body).toMatchObject({ error: { code: 'ALREADY_COLLECTED' } });
      }

      await expect(storedCollection(ticket)).resolves.toEqual(ONE);
    });

    it('answers every copy of one request with the same collection', async () => {
      const { staff, ticket } = await setUp();
      const actionId = randomUUID();

      const responses = await Promise.all(
        Array.from({ length: 5 }, () =>
          collect(staff, ticket, actionId).expect(200),
        ),
      );

      const answers = responses.map(
        ({ body }) =>
          (body as { data: TicketBody & { isRepeat: boolean } }).data,
      );

      for (const { collection } of answers) {
        expect(collection).toEqual(answers[0]?.collection);
      }

      // Only one of them may tell staff to hand over the laundry.
      expect(answers.filter(({ isRepeat }) => !isRepeat)).toHaveLength(1);

      await expect(storedCollection(ticket)).resolves.toEqual(ONE);
    });

    it('refuses the action ID of the payment', async () => {
      const { staff, ticket } = await setUp();

      const response = await collect(
        staff,
        ticket,
        ticket.payment?.actionId,
      ).expect(409);

      expect(response.body).toMatchObject({
        error: { code: 'ACTION_CONTENT_MISMATCH' },
      });

      await expect(storedCollection(ticket)).resolves.toEqual(NONE);
    });
  });

  describe('work on a collected ticket', () => {
    it('is refused', async () => {
      const { staff, ticket } = await setUp();

      await collect(staff, ticket).expect(200);

      const collected = await reload(staff, ticket);

      const response = await sendWork(
        staff,
        collected,
        'Bed Cover',
        'reopen',
      ).expect(409);

      expect(response.body).toMatchObject({
        error: { code: 'ALREADY_COLLECTED' },
      });

      await expect(reload(staff, ticket)).resolves.toEqual(collected);
    });

    it('answers a repeat of work saved before it', async () => {
      const { staff, ticket } = await setUp({ unfinished: ['Bed Cover'] });
      const finish = randomUUID();

      await work(staff, ticket, 'Bed Cover', 'finish', finish);

      await collect(staff, ticket).expect(200);

      const collected = await reload(staff, ticket);

      const repeat = await sendWork(
        staff,
        ticket,
        'Bed Cover',
        'finish',
        finish,
      ).expect(200);

      expect(collected.status).toBe('collected');
      expect(repeat.body).toEqual({ data: collected });
    });

    it('never wins together with the collection', async () => {
      const { staff, ticket } = await setUp();
      const outcomes = new Set<string | undefined>();

      // Undoes a round directly, because the API never can.
      const { ticket: tickets, ticketLine, collection } = context.prisma;
      const { id, readyAt } = ticket;

      const reset = () =>
        context.prisma.$transaction([
          collection.deleteMany({ where: { ticketId: id } }),
          ticketLine.updateMany({
            where: { ticketId: id },
            data: { progress: 'ready', completedAt: readyAt },
          }),
          tickets.update({
            where: { id },
            data: { collectedAt: null, readyAt },
          }),
        ]);

      for (let round = 0; round < 20; round += 1) {
        const current = await reload(staff, ticket);

        const confirm = () => collect(staff, current);
        const reopen = () => sendWork(staff, current, 'Bed Cover', 'reopen');

        // Each side goes first half the time.
        const responses =
          round % 2 === 0
            ? await Promise.all([confirm(), reopen()])
            : await Promise.all([reopen(), confirm()]);

        const refusals = responses.filter(({ status }) => status !== 200);

        expect(refusals).toHaveLength(1);

        const [refusal] = refusals.map(
          ({ body }) => (body as { error: { code: string } }).error.code,
        );

        const after = await reload(staff, ticket);

        expect(after.status).toBe(
          refusal === 'NOT_READY' ? 'in_progress' : 'collected',
        );

        outcomes.add(refusal);
        await reset();
      }

      expect(outcomes).toEqual(new Set(['NOT_READY', 'ALREADY_COLLECTED']));
    }, 30_000);
  });

  describe('access', () => {
    it.each<[string, StaffRole[], SessionContextKind | null]>([
      ['processing-only staff', ['processing'], 'shop'],
      ['an owner without the counter role', ['owner'], 'shop'],
      ['a remote owner', ['owner', 'counter'], 'remote'],
      ['a session without context', ['counter'], null],
    ])('refuses %s', async (_, roles, kind) => {
      const { shop, ticket } = await setUp();
      const staff = await signInStaff(shop, roles, kind);

      await expectRefusal(staff, ticket, 403, 'FORBIDDEN');
      await expect(storedCollection(ticket)).resolves.toEqual(NONE);
    });

    it('refuses an expired session', async () => {
      const { staff, ticket } = await setUp();

      await context.prisma.session.update({
        where: { id: staff.sessionId },
        data: { expiresAt: new Date('2020-01-01T00:00:00Z') },
      });

      await expectRefusal(staff, ticket, 401, 'UNAUTHORIZED');
      await expect(storedCollection(ticket)).resolves.toEqual(NONE);
    });

    it.each([
      ['another provider', false],
      ['the same provider', true],
    ])('hides a ticket from another shop of %s', async (_, isSameProvider) => {
      const { shop, ticket } = await setUp();

      const stranger = await signInStaff(
        await createShop(isSameProvider ? shop.shop.providerId : undefined),
      );

      await expectRefusal(stranger, ticket, 404, 'NOT_FOUND');
      await expect(storedCollection(ticket)).resolves.toEqual(NONE);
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

      await expect(storedCollection(ticket)).resolves.toEqual(NONE);
    });

    it.each<OperatingMode>(['mobile', 'hybrid'])(
      'refuses the server as the authority of a %s shop',
      async (operatingMode) => {
        const { shop, staff, ticket } = await setUp();

        await context.prisma.shop.update({
          where: { id: shop.shop.id },
          data: { operatingMode },
        });

        await expectRefusal(staff, ticket, 403, 'FORBIDDEN');
        await expect(storedCollection(ticket)).resolves.toEqual(NONE);
      },
    );
  });

  describe('the database itself', () => {
    /** Saves a collection without the service, and so without its checks. */
    function saveDirectly(
      { shop, staff, ticket }: Awaited<ReturnType<typeof setUp>>,
      fail?: Error,
    ) {
      const { providerId, id: shopId } = shop.shop;

      return context.app
        .get<ITicketRepository>(TICKET_REPOSITORY)
        .runTicketChange(async (change) => {
          await change.saveCollection(
            { providerId, shopId },
            {
              ticketId: ticket.id,
              collectedAt: new Date(),
              action: {
                actionId: randomUUID(),
                kind: 'ticket.collect',
                fingerprint: 'test',
                membershipId: staff.membership.id,
                sessionId: staff.sessionId,
              },
            },
          );

          if (fail) {
            throw fail;
          }
        });
    }

    it('keeps nothing when saving fails halfway', async () => {
      const prepared = await setUp();
      const failure = new Error('The database went away');

      await expect(saveDirectly(prepared, failure)).rejects.toBe(failure);

      await expect(storedCollection(prepared.ticket)).resolves.toEqual(NONE);
    });

    it('allows one per ticket', async () => {
      const prepared = await setUp();

      await saveDirectly(prepared);

      await expect(saveDirectly(prepared)).rejects.toMatchObject({
        code: 'P2002',
      });

      await expect(storedCollection(prepared.ticket)).resolves.toEqual(ONE);
    });

    it('allows none without a payment', async () => {
      const prepared = await setUp({ isPaid: false });

      await expect(saveDirectly(prepared)).rejects.toMatchObject({
        code: 'P2003',
      });

      await expect(storedCollection(prepared.ticket)).resolves.toEqual(NONE);
    });

    it('allows none while a service is unfinished', async () => {
      const prepared = await setUp({ unfinished: ['Bed Cover'] });

      await expect(saveDirectly(prepared)).rejects.toThrow(
        'ticket_collectedAt_check',
      );

      await expect(storedCollection(prepared.ticket)).resolves.toEqual(NONE);
    });
  });
});
