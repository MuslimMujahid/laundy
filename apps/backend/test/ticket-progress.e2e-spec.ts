import { randomUUID } from 'node:crypto';
import type { TrialShop } from '../scripts/trial-shop';
import {
  TICKET_REPOSITORY,
  type ITicketRepository,
} from '../src/database/interfaces';
import type { LineChangeKind, StaffRole } from '../src/generated/prisma/client';
import {
  exampleOrder,
  useShopApp,
  type Staff,
  type TicketBody,
  type SignInPlace,
} from './shop-fixtures';

type Change = {
  actionId: string;
  change: LineChangeKind;
  expectedRevision: number;
  reason?: string;
};

describe('Service progress (e2e)', () => {
  const context = useShopApp();
  const { signInStaff, createShop, save } = context;

  /** Signs in staff with both roles, who save the example order. */
  async function setUp() {
    const shop = await createShop();
    const staff = await signInStaff(shop, ['counter', 'processing']);
    const ticket = await save(staff, exampleOrder(shop));

    return { shop, ticket, staff };
  }

  function lineOf(ticket: TicketBody, label: string) {
    const line = ticket.lines.find((each) => each.label === label);

    if (!line) {
      throw new Error(`No ${label} on this ticket`);
    }

    return line;
  }

  /** A change to a line as this copy of the ticket shows it. */
  function changeOf(
    ticket: TicketBody,
    label: string,
    change: LineChangeKind,
    reason?: string,
  ): Change {
    const { revision } = lineOf(ticket, label);

    return {
      actionId: randomUUID(),
      change,
      expectedRevision: revision,
      reason,
    };
  }

  function send(
    { browser, membership }: Staff,
    ticket: TicketBody,
    label: string,
    change: object,
  ) {
    return browser
      .post(`/tickets/${ticket.id}/lines/${lineOf(ticket, label).id}/progress`)
      .send({ membershipId: membership.id, ...change });
  }

  async function apply(
    staff: Staff,
    ticket: TicketBody,
    label: string,
    change: LineChangeKind,
    reason?: string,
  ): Promise<TicketBody> {
    const response = await send(
      staff,
      ticket,
      label,
      changeOf(ticket, label, change, reason),
    ).expect(200);

    return (response.body as { data: TicketBody }).data;
  }

  /** Starts and finishes these lines. */
  async function finish(
    staff: Staff,
    ticket: TicketBody,
    labels: string[],
  ): Promise<TicketBody> {
    let current = ticket;

    for (const label of labels) {
      current = await apply(staff, current, label, 'start');
      current = await apply(staff, current, label, 'finish');
    }

    return current;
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

  async function countActions({ shop }: TrialShop): Promise<number> {
    return context.prisma.action.count({ where: { shopId: shop.id } });
  }

  const ALL = ['Cuci Setrika', 'Bed Cover', 'Setrika Saja'];

  describe('from intake to ready', () => {
    it('starts with every service received', async () => {
      const { ticket, staff } = await setUp();

      const loaded = await reload(staff, ticket);

      expect(loaded).toEqual(ticket);

      expect(loaded).toMatchObject({
        status: 'received',
        readyAt: null,
        changes: [],
      });

      expect(loaded.lines).toHaveLength(3);

      expect(
        loaded.lines.every(({ progress }) => progress === 'received'),
      ).toBe(true);
    });

    it('is in progress once one service has started', async () => {
      const { ticket, staff } = await setUp();

      const started = await apply(staff, ticket, 'Cuci Setrika', 'start');

      expect(started.status).toBe('in_progress');

      expect(started.lines.map(({ progress }) => progress)).toEqual([
        'in_progress',
        'received',
        'received',
      ]);

      await expect(reload(staff, ticket)).resolves.toEqual(started);
    });

    it('is ready only when the last service is finished', async () => {
      const { ticket, staff } = await setUp();

      const twoFinished = await finish(staff, ticket, [
        'Cuci Setrika',
        'Setrika Saja',
      ]);

      const almost = await apply(staff, twoFinished, 'Bed Cover', 'start');

      expect(twoFinished).toMatchObject({
        status: 'in_progress',
        readyAt: null,
      });

      expect(almost).toMatchObject({ status: 'in_progress', readyAt: null });

      const ready = await apply(staff, almost, 'Bed Cover', 'finish');

      expect(ready.status).toBe('ready');
      expect(ready.changes).toHaveLength(6);

      expect(ready.changes[0]).toMatchObject({
        kind: 'finish',
        lineId: lineOf(ticket, 'Bed Cover').id,
        staffName: 'Staff',
        changedAt: ready.readyAt,
      });

      expect(lineOf(ready, 'Bed Cover').completedAt).toBe(ready.readyAt);
      expect(ready.readyAt).not.toBeNull();
    });

    it('is ready once when the last two are finished together', async () => {
      const { ticket, staff } = await setUp();
      let current = await finish(staff, ticket, ['Cuci Setrika']);

      current = await apply(staff, current, 'Bed Cover', 'start');
      current = await apply(staff, current, 'Setrika Saja', 'start');

      await Promise.all([
        apply(staff, current, 'Bed Cover', 'finish'),
        apply(staff, current, 'Setrika Saja', 'finish'),
      ]);

      const ready = await reload(staff, ticket);

      expect(ready.status).toBe('ready');
      expect(ready.readyAt).toBe(ready.changes[0]?.changedAt);
    });
  });

  describe('reopening', () => {
    it('takes back ready and keeps the finish in the history', async () => {
      const { ticket, staff } = await setUp();
      const ready = await finish(staff, ticket, ALL);

      const reopened = await apply(
        staff,
        ready,
        'Bed Cover',
        'reopen',
        '  Still damp ',
      );

      expect(reopened).toMatchObject({ status: 'in_progress', readyAt: null });

      expect(lineOf(reopened, 'Bed Cover')).toMatchObject({
        progress: 'in_progress',
        completedAt: null,
      });

      expect(reopened.changes[0]).toMatchObject({
        kind: 'reopen',
        reason: 'Still damp',
      });

      expect(reopened.changes.slice(1)).toEqual(ready.changes);

      // What was agreed at intake stays the same.
      const agreed = ({ lines, ...rest }: TicketBody) => ({
        reference: rest.reference,
        customerName: rest.customerName,
        promisedAt: rest.promisedAt,
        totalIdr: rest.totalIdr,
        lines: lines.map(({ label, quantity, unitPriceIdr, amountIdr }) => ({
          label,
          quantity,
          unitPriceIdr,
          amountIdr,
        })),
      });

      expect(agreed(reopened)).toEqual(agreed(ticket));
    });

    it('is ready again from the latest finish', async () => {
      const { ticket, staff } = await setUp();
      const first = await finish(staff, ticket, ALL);

      const second = await apply(
        staff,
        await apply(staff, first, 'Bed Cover', 'reopen', 'Still damp'),
        'Bed Cover',
        'finish',
      );

      expect(second.readyAt).toBe(second.changes[0]?.changedAt);

      expect(Date.parse(second.readyAt ?? '')).toBeGreaterThan(
        Date.parse(first.readyAt ?? ''),
      );

      expect(
        second.changes
          .filter(({ lineId }) => lineId === lineOf(ticket, 'Bed Cover').id)
          .map(({ kind }) => kind),
      ).toEqual(['finish', 'reopen', 'finish', 'start']);
    });

    it.each<[string, string | undefined]>([
      ['no reason', undefined],
      ['a blank reason', '   '],
      ['a reason over 200 characters', 'x'.repeat(201)],
      ['a NUL character in the reason', 'damp\0'],
    ])('is refused with %s', async (_, reason) => {
      const { shop, ticket, staff } = await setUp();
      const finished = await finish(staff, ticket, ['Bed Cover']);
      const before = await countActions(shop);

      const response = await send(
        staff,
        finished,
        'Bed Cover',
        changeOf(finished, 'Bed Cover', 'reopen', reason),
      ).expect(400);

      expect(response.body).toMatchObject({ error: { code: 'BAD_REQUEST' } });
      await expect(reload(staff, ticket)).resolves.toEqual(finished);
      await expect(countActions(shop)).resolves.toBe(before);
    });
  });

  describe('changes that no longer fit', () => {
    it.each<[LineChangeKind, string]>([
      ['finish', 'received'],
      ['reopen', 'received'],
      ['start', 'in_progress'],
      ['reopen', 'in_progress'],
      ['start', 'ready'],
      ['finish', 'ready'],
    ])('refuses to %s a service that is %s', async (change, progress) => {
      const { ticket, staff } = await setUp();
      let current = ticket;

      if (progress !== 'received') {
        current = await apply(staff, current, 'Bed Cover', 'start');
      }

      if (progress === 'ready') {
        current = await apply(staff, current, 'Bed Cover', 'finish');
      }

      const response = await send(
        staff,
        current,
        'Bed Cover',
        changeOf(current, 'Bed Cover', change, 'Still damp'),
      ).expect(409);

      expect(response.body).toMatchObject({ error: { code: 'LINE_CHANGED' } });
      await expect(reload(staff, ticket)).resolves.toEqual(current);
    });

    it('refuses a change based on an old view of the service', async () => {
      const { ticket, staff } = await setUp();
      const started = await apply(staff, ticket, 'Bed Cover', 'start');
      const oldFinish = changeOf(started, 'Bed Cover', 'finish');

      const reopened = await apply(
        staff,
        await apply(staff, started, 'Bed Cover', 'finish'),
        'Bed Cover',
        'reopen',
        'Still damp',
      );

      // In progress again, as in the old view, but not the same work.
      const response = await send(
        staff,
        started,
        'Bed Cover',
        oldFinish,
      ).expect(409);

      expect(response.body).toMatchObject({ error: { code: 'LINE_CHANGED' } });
      await expect(reload(staff, ticket)).resolves.toEqual(reopened);
    });

    it('lets one of two people finish the same service', async () => {
      const { shop, ticket, staff } = await setUp();
      const colleague = await signInStaff(shop, ['processing']);
      const started = await apply(staff, ticket, 'Bed Cover', 'start');

      const responses = await Promise.all(
        [staff, colleague].map((person) =>
          send(
            person,
            started,
            'Bed Cover',
            changeOf(started, 'Bed Cover', 'finish'),
          ),
        ),
      );

      expect(new Set(responses.map(({ status }) => status))).toEqual(
        new Set([200, 409]),
      );

      const { changes } = await reload(staff, ticket);

      expect(changes.map(({ kind }) => kind)).toEqual(['finish', 'start']);
    });
  });

  describe('repeating a change', () => {
    it('changes nothing the second time', async () => {
      const { shop, ticket, staff } = await setUp();
      const start = changeOf(ticket, 'Bed Cover', 'start');

      const first = await send(staff, ticket, 'Bed Cover', start).expect(200);
      const second = await send(staff, ticket, 'Bed Cover', start).expect(200);

      expect(second.body).toEqual(first.body);
      await expect(countActions(shop)).resolves.toBe(2);
    });

    it('keeps the ready time of a repeated last finish', async () => {
      const { shop, ticket, staff } = await setUp();

      const almost = await apply(
        staff,
        await finish(staff, ticket, ['Cuci Setrika', 'Setrika Saja']),
        'Bed Cover',
        'start',
      );

      const last = changeOf(almost, 'Bed Cover', 'finish');

      const first = await send(staff, almost, 'Bed Cover', last).expect(200);
      const second = await send(staff, almost, 'Bed Cover', last).expect(200);

      expect(second.body).toEqual(first.body);
      expect(second.body).toMatchObject({ data: { status: 'ready' } });
      await expect(countActions(shop)).resolves.toBe(7);
    });

    it('returns the ticket as it is now', async () => {
      const { ticket, staff } = await setUp();
      const start = changeOf(ticket, 'Bed Cover', 'start');

      const first = await send(staff, ticket, 'Bed Cover', start).expect(200);
      const started = (first.body as { data: TicketBody }).data;
      const finished = await apply(staff, started, 'Bed Cover', 'finish');

      const repeat = await send(staff, ticket, 'Bed Cover', start).expect(200);

      expect(repeat.body).toEqual({ data: finished });
    });

    it('is saved once when repeats arrive together', async () => {
      const { shop, ticket, staff } = await setUp();
      const start = changeOf(ticket, 'Bed Cover', 'start');

      await Promise.all(
        Array.from({ length: 5 }, () =>
          send(staff, ticket, 'Bed Cover', start).expect(200),
        ),
      );

      await expect(countActions(shop)).resolves.toBe(2);
    });

    it('refuses the same action ID for another service', async () => {
      const { ticket, staff } = await setUp();
      const start = changeOf(ticket, 'Bed Cover', 'start');

      const first = await send(staff, ticket, 'Bed Cover', start).expect(200);

      const response = await send(staff, ticket, 'Cuci Setrika', start).expect(
        409,
      );

      expect(response.body).toMatchObject({
        error: { code: 'ACTION_CONTENT_MISMATCH' },
      });

      await expect(reload(staff, ticket)).resolves.toEqual(
        (first.body as { data: TicketBody }).data,
      );
    });
  });

  describe('access', () => {
    async function expectRefusal(
      staff: Staff,
      ticket: TicketBody,
      status: number,
      code: string,
    ) {
      const response = await send(
        staff,
        ticket,
        'Bed Cover',
        changeOf(ticket, 'Bed Cover', 'start'),
      ).expect(status);

      expect(response.body).toMatchObject({ error: { code } });

      const line = await context.prisma.ticketLine.findUniqueOrThrow({
        where: { id: lineOf(ticket, 'Bed Cover').id },
      });

      expect(line).toMatchObject({ progress: 'received', revision: 1 });
    }

    it.each<[string, StaffRole[], SignInPlace]>([
      ['counter-only staff', ['counter'], 'shop'],
      ['an owner without the processing role', ['owner'], 'shop'],
      ['a remote session', ['owner', 'processing'], 'remote'],
      [
        'someone elsewhere with only a password',
        ['processing'],
        'password only elsewhere',
      ],
    ])('refuses %s', async (_, roles, kind) => {
      const { shop, ticket } = await setUp();

      await expectRefusal(
        await signInStaff(shop, roles, kind),
        ticket,
        403,
        'FORBIDDEN',
      );
    });

    it('needs no other role than processing', async () => {
      const { shop, ticket } = await setUp();
      const processing = await signInStaff(shop, ['processing']);

      await expect(
        apply(processing, ticket, 'Bed Cover', 'start'),
      ).resolves.toMatchObject({ status: 'in_progress' });
    });

    it("hides another shop's ticket", async () => {
      const { ticket } = await setUp();
      const stranger = await signInStaff(await createShop(), ['processing']);

      const response = await send(
        stranger,
        ticket,
        'Bed Cover',
        changeOf(ticket, 'Bed Cover', 'start'),
      );

      expect(response.body).toEqual({
        error: {
          code: 'NOT_FOUND',
          message: 'No ticket has this ID',
          details: {},
        },
      });

      await expectRefusal(stranger, ticket, 404, 'NOT_FOUND');
    });

    it("saves nothing from a colleague's page", async () => {
      const { shop, ticket, staff } = await setUp();
      const { browser } = await signInStaff(shop, ['processing']);

      // Both pages share the browser, so its session is now the colleague's.
      await expectRefusal(
        { ...staff, browser },
        ticket,
        409,
        'SESSION_CHANGED',
      );
    });

    it('refuses a service of another ticket', async () => {
      const { shop, ticket, staff } = await setUp();
      const other = await save(staff, exampleOrder(shop));

      await expectRefusal(staff, { ...other, id: ticket.id }, 404, 'NOT_FOUND');
    });

    it('stops as soon as the membership is inactive', async () => {
      const { ticket, staff } = await setUp();

      await context.prisma.membership.update({
        where: { id: staff.membership.id },
        data: { active: false },
      });

      await expectRefusal(staff, ticket, 403, 'FORBIDDEN');
    });

    it('refuses an expired session', async () => {
      const { ticket, staff } = await setUp();

      await context.prisma.session.update({
        where: { id: staff.sessionId },
        data: { expiresAt: new Date('2020-01-01T00:00:00Z') },
      });

      await expectRefusal(staff, ticket, 401, 'UNAUTHORIZED');
    });
  });

  it('never shows half of a change that is saved during a load', async () => {
    const { shop, ticket, staff } = await setUp();
    const started = await apply(staff, ticket, 'Bed Cover', 'start');
    const line = lineOf(started, 'Bed Cover');
    const scope = { providerId: shop.shop.providerId, shopId: shop.shop.id };
    const actionId = randomUUID();
    const changedAt = new Date();

    // Holds a load back between reading the lines and reading the history, and
    // saves a finish in that gap.
    const loading = await context.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`LOCK TABLE "line_change" IN ACCESS EXCLUSIVE MODE`;

      const load = reload(staff, ticket);
      let isWaiting = false;

      while (!isWaiting) {
        // PostgreSQL shows a transaction the same sessions until this is
        // called, so a connection opened since then would stay hidden.
        await tx.$executeRaw`SELECT pg_stat_clear_snapshot()`;

        // Other test files use the same database at the same time, and only
        // this app's own load counts.
        const waiting = await tx.$queryRaw<unknown[]>`
          SELECT 1 FROM pg_locks
          JOIN pg_stat_activity USING (pid)
          WHERE relation = '"line_change"'::regclass AND NOT granted
            AND application_name = current_setting('application_name')
        `;

        isWaiting = waiting.length > 0;
      }

      await tx.ticketLine.update({
        where: { id: line.id },
        data: { progress: 'ready', revision: 3, completedAt: changedAt },
      });

      await tx.action.create({
        data: {
          ...scope,
          actionId,
          ticketId: ticket.id,
          kind: 'line.finish',
          fingerprint: 'test',
          membershipId: staff.membership.id,
          sessionId: staff.sessionId,
          createdAt: changedAt,
        },
      });

      await tx.lineChange.create({
        data: {
          ...scope,
          actionId,
          ticketId: ticket.id,
          lineId: line.id,
          kind: 'finish',
          revision: 3,
        },
      });

      // Wrapped, because returning the promise itself would wait for it here.
      return { load };
    });

    await expect(loading.load).resolves.toEqual(started);

    await expect(reload(staff, ticket)).resolves.toMatchObject({
      changes: [{ actionId }, {}],
    });
  });

  it('rolls everything back when a change fails halfway', async () => {
    const { shop, ticket, staff } = await setUp();
    const scope = { providerId: shop.shop.providerId, shopId: shop.shop.id };
    const repository = context.app.get<ITicketRepository>(TICKET_REPOSITORY);
    const changedAt = new Date();

    // The line and ticket are written first, then the membership is unknown.
    const failedChange = repository.runTicketChange((change) =>
      change.saveLineChange(scope, {
        ticketId: ticket.id,
        line: {
          id: lineOf(ticket, 'Bed Cover').id,
          progress: 'ready',
          revision: 2,
          completedAt: changedAt,
        },
        readyAt: changedAt,
        changedAt,
        kind: 'finish',
        reason: null,
        action: {
          actionId: randomUUID(),
          kind: 'line.finish',
          fingerprint: 'test',
          membershipId: randomUUID(),
          sessionId: staff.sessionId,
        },
      }),
    );

    await expect(failedChange).rejects.toMatchObject({ code: 'P2003' });
    await expect(reload(staff, ticket)).resolves.toEqual(ticket);
    await expect(countActions(shop)).resolves.toBe(1);
  });
});
