import {
  connectionTo,
  createOwnDatabase,
  dropDatabase,
  OWN_DATABASE,
} from './own-database';
import { randomUUID } from 'node:crypto';
import { jest } from '@jest/globals';
import type { TrialShop } from '../scripts/trial-shop';
import { withClient } from '../scripts/backup/connection';
import type { TicketCheckResult } from '../src/generated/prisma/client';
import { RecoveryService } from '../src/modules/recovery/services';
import { SetUpShopService } from '../src/modules/staff/services';
import { RESTORE_MARK } from '../src/shared/recovery';
import { codeFrom } from './authenticator';
import { sessionSteps } from './session-steps';
import { deliverySteps } from './delivery-steps';
import { pickupSteps } from './pickup-steps';
import {
  exampleOrder,
  PASSWORD,
  useShopApp,
  type Staff,
  type TicketBody,
} from './shop-fixtures';
import { staffSteps } from './staff-steps';
import { ticketSteps } from './ticket-steps';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const NUMBERING_START = Date.parse('2026-12-01T00:00:00Z');
const RECORDS_UNTIL = new Date('2026-12-20T16:00:00.000Z');

/** The first ticket number of a recovery: one every ten seconds. */
const numberAt = (time: Date) =>
  Math.floor((time.getTime() - NUMBERING_START) / 10_000);

/**
 * A recovery is for the whole database, so this file has one of its own.
 * `backup.e2e-spec.ts` begins one with the command, after a real restore.
 */
describe('Recovery after a restore (e2e)', () => {
  beforeAll(createOwnDatabase, 60_000);

  const context = useShopApp();
  const { signInStaff, createShop, save } = context;

  const { openShop, setUp, sendWork, collect, reload, finishDirectly, pay } =
    ticketSteps(context);

  const { openPickup, fetchedOrder, request } = pickupSteps(context);
  const sessions = sessionSteps(context);
  const people = staffSteps(context);
  const deliveries = deliverySteps(context);

  afterAll(() => dropDatabase(OWN_DATABASE));

  const begin = (recordsUntil: Date | null = RECORDS_UNTIL) =>
    context.app
      .get(RecoveryService)
      .begin({ database: OWN_DATABASE, recordsUntil });

  const signInOwner = (shop: TrialShop) =>
    signInStaff(shop, ['owner'], 'shop with a code');

  /** After a recovery, with new people who can work at the shop. */
  async function recover(shop: TrialShop) {
    await begin();

    return {
      staff: await signInStaff(shop, ['counter', 'processing']),
      owner: await signInOwner(shop),
    };
  }

  function sendCheck(
    { browser, membership }: Pick<Staff, 'browser' | 'membership'>,
    { id }: Pick<TicketBody, 'id'>,
    result: TicketCheckResult,
    actionId: string = randomUUID(),
  ) {
    return browser
      .post(`/tickets/${id}/check`)
      .send({ actionId, membershipId: membership.id, result });
  }

  async function check(...parts: Parameters<typeof sendCheck>) {
    const response = await sendCheck(...parts).expect(200);

    return (response.body as { data: TicketBody }).data;
  }

  const sendPayment = (
    { browser, membership }: Staff,
    { id, totalIdr }: TicketBody,
  ) =>
    browser.post(`/tickets/${id}/payment`).send({
      actionId: randomUUID(),
      membershipId: membership.id,
      amountIdr: totalIdr,
      method: 'cash',
    });

  const sendCancellation = (
    { browser, membership }: Staff,
    { id, revision }: TicketBody,
  ) =>
    browser.post(`/tickets/${id}/cancellation`).send({
      actionId: randomUUID(),
      membershipId: membership.id,
      expectedRevision: revision,
      reason: 'Changed their mind',
    });

  const sendHold = ({ browser, membership }: Staff, { id }: TicketBody) =>
    browser.post(`/tickets/${id}/holds`).send({
      actionId: randomUUID(),
      membershipId: membership.id,
      kind: 'dispute',
      reason: 'Says a shirt is missing',
    });

  /** Everything saved about a ticket, to see that nothing has changed. */
  const stored = ({ id }: Pick<TicketBody, 'id'>) =>
    context.prisma.ticket.findUniqueOrThrow({
      where: { id },
      include: {
        actions: { orderBy: { actionId: 'asc' } },
        lines: { orderBy: { position: 'asc' } },
        lineChanges: true,
        payment: true,
        collection: true,
        holds: true,
        corrections: true,
        cancellation: true,
        checks: true,
      },
    });

  async function expectRefusal(
    request: ReturnType<typeof sendCheck>,
    status: number,
    code: string,
  ) {
    const { body } = (await request.expect(status)) as {
      body: { error: { code: string } };
    };

    expect(body.error.code).toBe(code);
  }

  async function listed({ browser, membership }: Staff, list: string) {
    const response = await browser
      .get('/tickets')
      .query({ membershipId: membership.id, list })
      .expect(200);

    return (
      response.body as { data: { reference: string; isUnchecked: boolean }[] }
    ).data.map(({ reference, isUnchecked }) => ({ reference, isUnchecked }));
  }

  async function notDue({ browser, membership }: Staff) {
    const response = await browser
      .get('/overview')
      .query({ membershipId: membership.id })
      .expect(200);

    return (response.body as { data: { notDue: { tickets: object[] } } }).data
      .notDue.tickets;
  }

  /** Who recorded what this action did. */
  const authorOf = (actionId: string) =>
    context.prisma.action.findFirstOrThrow({
      where: { actionId },
      select: { membershipId: true, kind: true },
    });

  /** Marks the database as `db:restore` does. */
  const mark = (time: Date) =>
    withClient(connectionTo(OWN_DATABASE), async (client) => {
      await client.query(RESTORE_MARK.create);
      await client.query(RESTORE_MARK.add, [time]);
    });

  const isMarked = () =>
    withClient(connectionTo(OWN_DATABASE), async (client) => {
      const { rows } = await client.query<{ exists: boolean }>(
        RESTORE_MARK.exists,
      );

      return rows[0]?.exists;
    });

  describe('beginning it', () => {
    it('A2: ends every way to get in, in every shop', async () => {
      const shops = [await createShop(), await createShop()] as const;

      const everyone = await Promise.all(
        shops.flatMap((shop) => [
          signInStaff(shop),
          signInOwner(shop),
          signInStaff(shop, ['owner'], 'remote'),
        ]),
      );

      const [, owner] = everyone as [Staff, Staff];
      const member = await people.add(owner);
      const { token } = await people.createLink(owner, member.membershipId);

      const { browser, computerId } = await context.openShopBrowser(
        owner.membership,
      );

      const emails = await Promise.all(everyone.map(sessions.emailOf));
      const email = emails[1] ?? '';

      const { shops: recovering, recordsUntil } = await begin();

      expect(recordsUntil).toEqual(RECORDS_UNTIL);

      for (const { shop } of shops) {
        expect(recovering).toContainEqual({
          id: shop.id,
          name: shop.name,
          owners: expect.any(Array) as string[],
          uncheckedTickets: 0,
          nextTicketNumber: expect.any(Number) as number,
        });
      }

      expect(
        recovering.find(({ name }) => name === shops[0].shop.name)?.owners,
      ).toContain(email);

      for (const person of everyone) {
        await person.browser.get('/shop-session').expect(401);
      }

      for (const each of emails) {
        await sessions.enterPassword(browser, each).expect(401);
      }

      await people.choosePassword(token).expect(400);

      // The computer no longer counts as the shop's, even with a new password.
      const link = await context.app
        .get(SetUpShopService)
        .createOwnerLink(email, { resetSecondFactor: false });

      await people.choosePassword(link.token).expect(200);
      await sessions.enterPassword(browser, email).expect(200);

      const { body } = (await browser.get('/shop-session').expect(403)) as {
        body: { error: { code: string } };
      };

      expect(body.error.code).toBe('SECOND_FACTOR_REQUIRED');

      await expect(
        context.prisma.shopComputer.findUniqueOrThrow({
          where: { id: computerId },
        }),
      ).resolves.toMatchObject({
        removedAt: expect.any(Date) as Date,
        removedById: null,
        removedSessionId: null,
      });
    });

    it('A3: refuses the wrong database, and a time that makes no sense', async () => {
      const { staff } = await openShop();

      const refusals = [
        context.app
          .get(RecoveryService)
          .begin({ database: 'laundy', recordsUntil: RECORDS_UNTIL }),
        begin(null),
        begin(new Date(Date.now() + MINUTE)),
      ];

      const messages = await Promise.all(
        refusals.map((refusal) =>
          refusal.then(String, (error: Error) => error.message),
        ),
      );

      expect(messages).toEqual([
        `BACKEND_DB_NAME is ${OWN_DATABASE}, not laundy. Nothing was changed`,
        expect.stringContaining("wasn't restored by db:restore"),
        'The records can only end before now',
      ]);

      await mark(RECORDS_UNTIL);

      try {
        await expect(begin()).rejects.toThrow('This database knows its backup');
        await expect(isMarked()).resolves.toBe(true);
      } finally {
        await withClient(connectionTo(OWN_DATABASE), (client) =>
          client.query(RESTORE_MARK.remove),
        );
      }

      await staff.browser.get('/shop-session').expect(200);
    });

    it('A1: uses the earliest time of a marked database', async () => {
      const earlier = new Date(RECORDS_UNTIL.getTime() - MINUTE);
      const recovery = context.app.get(RecoveryService);

      await mark(RECORDS_UNTIL);
      await mark(earlier);

      await expect(recovery.requireBegun()).rejects.toThrow(
        'Run shop:begin-recovery first',
      );

      await expect(begin(null)).resolves.toMatchObject({
        recordsUntil: earlier,
      });

      await expect(recovery.requireBegun()).resolves.toBeUndefined();
    });

    it('A4: changes nothing if it fails halfway', async () => {
      const { staff, ticket } = await setUp();
      const before = await stored(ticket);

      await mark(RECORDS_UNTIL);

      // The last thing that it writes.
      await context.prisma.$executeRawUnsafe(
        `ALTER TABLE ticket ADD CONSTRAINT broken CHECK ("recoveryId" IS NULL) NOT VALID`,
      );

      try {
        await expect(begin(null)).rejects.toThrow();
      } finally {
        await context.prisma.$executeRawUnsafe(
          'ALTER TABLE ticket DROP CONSTRAINT broken',
        );
      }

      await expect(isMarked()).resolves.toBe(true);
      await expect(stored(ticket)).resolves.toEqual(before);
      await staff.browser.get('/shop-session').expect(200);
      await begin(null);
    });

    it('A6: never gives a number out again', async () => {
      const shop = await createShop();
      const higher = await createShop();
      const far = numberAt(new Date()) + 1_000_000;

      await context.prisma.shop.update({
        where: { id: shop.shop.id },
        data: { nextTicketNumber: 16 },
      });

      await context.prisma.shop.update({
        where: { id: higher.shop.id },
        data: { nextTicketNumber: far },
      });

      const { startedAt } = await begin();
      const staff = await signInStaff(shop);
      const first = await save(staff, exampleOrder(shop));
      const second = await save(staff, exampleOrder(shop));

      expect([first.reference, second.reference]).toEqual([
        `W-${numberAt(startedAt)}`,
        `W-${numberAt(startedAt) + 1}`,
      ]);

      // Nothing was lost about an order that came in afterwards.
      expect(first).toMatchObject({ recovery: null, checks: [] });

      await expect(
        save(await signInStaff(higher), exampleOrder(higher)),
      ).resolves.toMatchObject({ reference: `W-${far}` });
    });

    it('P11: numbers home pickups far above the lost ones too', async () => {
      const shop = await createShop();
      const { staff, near, pickup } = await openPickup(shop);

      await begin();

      const again = await signInStaff(shop);
      const order = await save(again, fetchedOrder(shop, pickup, near));

      // The backup doesn't know whether it was an order, so staff decide.
      expect(order).toMatchObject({ pickup: { reference: 'J-0001' } });

      const next = await request(again);

      expect(Number(next.reference.replace(/\D/g, ''))).toBeGreaterThan(1_000);

      await staff.browser.get('/shop-session').expect(401);
    });

    it('A6: never does after a second loss either', async () => {
      const shop = await createShop();
      const first = await begin();
      const staff = await signInStaff(shop);

      // As many as a busy counter takes in again.
      const used = [
        await save(staff, exampleOrder(shop)),
        await save(staff, exampleOrder(shop)),
        await save(staff, exampleOrder(shop)),
      ];

      // The same backup again, half a minute later, without those orders.
      await context.prisma.shop.update({
        where: { id: shop.shop.id },
        data: { nextTicketNumber: 1 },
      });

      jest.useFakeTimers({
        advanceTimers: true,
        doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval'],
        now: first.startedAt.getTime() + 30_000,
      });

      const { shops } = await begin().finally(() => jest.useRealTimers());
      const next = shops.find(({ id }) => id === shop.shop.id);

      for (const { reference } of used) {
        expect(Number(reference.replace(/\D/g, ''))).toBeLessThan(
          next?.nextTicketNumber ?? 0,
        );
      }
    });

    it('A7: marks the open orders, and leaves the rest as it was', async () => {
      const opened = await openShop();
      const { shop, staff } = opened;
      const received = await save(staff, exampleOrder(shop));
      const { ticket: ready } = await setUp({ isPaid: false }, opened);
      const { ticket: paid } = await setUp({}, opened);
      const { ticket: held } = await setUp({}, opened);
      const { ticket: collected } = await setUp({}, opened);
      const cancelled = await save(staff, exampleOrder(shop));
      const before = await signInOwner(shop);

      await sendHold(staff, held).expect(200);
      await collect(staff, collected).expect(200);
      await sendCancellation(before, cancelled).expect(200);

      const open = [received, ready, paid, held];
      const ended = [collected, cancelled];
      const endedBefore = await Promise.all(ended.map(stored));

      const { owner } = await recover(shop);

      await expect(Promise.all(ended.map(stored))).resolves.toEqual(
        endedBefore,
      );

      for (const ticket of open) {
        await expect(reload(owner, ticket)).resolves.toMatchObject({
          recovery: { recordsUntil: RECORDS_UNTIL.toISOString() },
          checks: [],
        });
      }

      await expect(listed(owner, 'unchecked')).resolves.toEqual(
        open.map(({ reference }) => ({ reference, isUnchecked: true })),
      );
    });

    it('A7: keeps the older missing period of an order that still waits', async () => {
      const { shop, staff } = await openShop();
      const waiting = await save(staff, exampleOrder(shop));

      await begin(new Date('2026-12-01T00:00:00Z'));

      const newer = await save(await signInStaff(shop), exampleOrder(shop));

      const { owner } = await recover(shop);

      await expect(reload(owner, waiting)).resolves.toMatchObject({
        recovery: { recordsUntil: '2026-12-01T00:00:00.000Z' },
      });

      await expect(reload(owner, newer)).resolves.toMatchObject({
        recovery: { recordsUntil: RECORDS_UNTIL.toISOString() },
      });
    });
  });

  it('A5: lets the owner in with a new link, and then everyone else', async () => {
    const shop = await createShop();

    const { app, email, membership } = await sessions.signInWithApp(
      shop,
      ['owner'],
      'shop',
    );

    const colleague = await signInStaff(shop);
    const colleagueEmail = await sessions.emailOf(colleague);

    await begin();

    const { token, needsSecondFactor } = await context.app
      .get(SetUpShopService)
      .createOwnerLink(email, { resetSecondFactor: false });

    expect(needsSecondFactor).toBe(true);
    await people.choosePassword(token).expect(200);

    const browser = context.openBrowser();

    await sessions.enterPassword(browser, email).expect(200);
    await browser.get('/shop-session').expect(401);
    await sessions.enterCode(browser, codeFrom(app.uri)).expect(200);

    const owner = { browser, membership, sessionId: '' };

    await sessions.register(owner);

    await expect(
      people.find(owner, colleague.membership.id),
    ).resolves.toMatchObject({ signIn: 'no_password', active: true });

    // On the computer that is registered again.
    await browser.post('/api/auth/sign-out').send({}).expect(200);
    await sessions.enterPassword(browser, colleagueEmail).expect(401);
    await sessions.enterPassword(browser, email).expect(200);
    await sessions.enterCode(browser, codeFrom(app.uri)).expect(200);

    const link = await people.createLink(owner, colleague.membership.id);

    await people.choosePassword(link.token, `${PASSWORD}-new`).expect(200);

    await browser.post('/api/auth/sign-out').send({}).expect(200);

    await sessions
      .enterPassword(browser, colleagueEmail, { password: `${PASSWORD}-new` })
      .expect(200);

    await expect(
      save({ ...colleague, browser }, exampleOrder(shop)),
    ).resolves.toMatchObject({ status: 'received' });
  });

  describe('an order that nobody has checked', () => {
    it('A8: can only be put on hold', async () => {
      const opened = await openShop();
      const { shop } = opened;
      const { ticket: ready } = await setUp({}, opened);
      const received = await save(opened.staff, exampleOrder(shop));
      const { staff, owner } = await recover(shop);
      const before = await Promise.all([ready, received].map(stored));

      const correction = {
        actionId: randomUUID(),
        membershipId: owner.membership.id,
        expectedRevision: 1,
        reason: 'Weighed again',
        customerName: 'Ibu Dewi',
        promisedAt: received.promisedAt,
        lines: received.lines.map(({ id, quantity }) => ({
          lineId: id,
          quantity,
        })),
      };

      for (const request of [
        sendWork(staff, received, 'Bed Cover', 'start'),
        sendPayment(staff, received),
        collect(staff, ready),
        sendCancellation(owner, received),
        owner.browser
          .post(`/tickets/${received.id}/correction`)
          .send(correction),
      ]) {
        await expectRefusal(request, 409, 'NOT_CHECKED');
      }

      await expect(Promise.all([ready, received].map(stored))).resolves.toEqual(
        before,
      );

      const response = await sendHold(staff, ready).expect(200);
      const [hold] = (response.body as { data: TicketBody }).data.holds;

      await owner.browser
        .post(`/tickets/${ready.id}/holds/${hold?.actionId}/resolution`)
        .send({
          actionId: randomUUID(),
          membershipId: owner.membership.id,
          note: 'The shirt was found',
        })
        .expect(200);

      await expectRefusal(collect(staff, ready), 409, 'NOT_CHECKED');
    });

    it('A13: can only be checked by an owner at the shop', async () => {
      const opened = await openShop();
      const { shop } = opened;
      const { ticket } = await setUp({}, opened);
      const { staff, owner } = await recover(shop);
      const processing = await signInStaff(shop, ['processing']);
      const elsewhere = await signInStaff(shop, ['owner'], 'remote');
      const stranger = await signInOwner(await createShop());
      const former = await signInOwner(shop);
      const before = await stored(ticket);

      await people.setAccess(owner, former.membership.id, { active: false });

      for (const person of [staff, processing]) {
        await expectRefusal(
          sendCheck(person, ticket, 'paid'),
          403,
          'FORBIDDEN',
        );
      }

      await expectRefusal(
        sendCheck(elsewhere, ticket, 'handed_over'),
        403,
        'FORBIDDEN',
      );

      await expectRefusal(
        sendCheck(stranger, ticket, 'as_recorded'),
        404,
        'NOT_FOUND',
      );

      await expectRefusal(
        sendCheck(former, ticket, 'as_recorded'),
        401,
        'UNAUTHORIZED',
      );

      // A page that was opened by someone else.
      await expectRefusal(
        sendCheck(
          { browser: owner.browser, membership: elsewhere.membership },
          ticket,
          'as_recorded',
        ),
        409,
        'SESSION_CHANGED',
      );

      await owner.browser
        .post(`/tickets/${ticket.id}/check`)
        .send({
          actionId: randomUUID(),
          membershipId: owner.membership.id,
          result: 'lost',
        })
        .expect(400);

      await expect(stored(ticket)).resolves.toEqual(before);
    });

    it("A13: can't be checked where a phone decides about payments", async () => {
      const shop = await createShop(undefined, 'hybrid');
      const ticket = await save(await signInStaff(shop), exampleOrder(shop));
      const { owner } = await recover(shop);

      await expectRefusal(
        sendCheck(owner, ticket, 'handed_over'),
        403,
        'FORBIDDEN',
      );
    });

    it('A14: is shown with the missing period', async () => {
      const { shop, staff: earlier } = await openShop();
      const ticket = await save(earlier, exampleOrder(shop));
      const { staff, owner } = await recover(shop);
      const remote = await signInStaff(shop, ['owner'], 'remote');

      const fresh = await save(staff, {
        ...exampleOrder(shop),
        promisedAt: '2099-12-29T14:00:00+07:00',
      });

      const recoveriesOf = async ({ browser }: Staff) => {
        const response = await browser.get('/shop-session').expect(200);

        return (response.body as { data: { recoveries: unknown } }).data
          .recoveries;
      };

      const recovery = {
        recordsUntil: RECORDS_UNTIL.toISOString(),
        startedAt: expect.any(String) as string,
        hasUncheckedTickets: true,
      };

      await expect(recoveriesOf(staff)).resolves.toEqual([recovery]);
      await expect(recoveriesOf(remote)).resolves.toEqual([recovery]);

      await expect(listed(staff, 'unfinished')).resolves.toEqual([
        { reference: ticket.reference, isUnchecked: true },
        { reference: fresh.reference, isUnchecked: false },
      ]);

      await expect(notDue(remote)).resolves.toMatchObject([
        { isUnchecked: true },
        { isUnchecked: false },
      ]);

      const found = await staff.browser
        .post('/tickets/search')
        .send({ membershipId: staff.membership.id, query: 'Sari' })
        .expect(200);

      expect(
        (found.body as { data: { reference: string }[] }).data.find(
          ({ reference }) => reference === ticket.reference,
        ),
      ).toMatchObject({ isUnchecked: true });

      await check(owner, ticket, 'as_recorded');
      await expect(listed(staff, 'unchecked')).resolves.toEqual([]);

      // Orders from the missing period can still turn up.
      await expect(recoveriesOf(staff)).resolves.toEqual([
        { ...recovery, hasUncheckedTickets: false },
      ]);

      await context.prisma.recovery.updateMany({
        where: { shopId: shop.shop.id },
        data: {
          recordsUntil: new Date(Date.now() - 16 * DAY),
          startedAt: new Date(Date.now() - 15 * DAY),
        },
      });

      await expect(recoveriesOf(staff)).resolves.toEqual([]);
    });

    it('A14: is shown for as long as it takes, with every missing period', async () => {
      const { shop, staff } = await openShop();
      const older = new Date('2026-12-01T00:00:00Z');

      await save(staff, exampleOrder(shop));
      await begin(older);

      await context.prisma.recovery.updateMany({
        where: { shopId: shop.shop.id },
        data: { startedAt: new Date(Date.now() - 15 * DAY) },
      });

      await save(await signInStaff(shop), exampleOrder(shop));
      await begin();

      const { browser } = await signInStaff(shop);
      const response = await browser.get('/shop-session').expect(200);

      expect(
        (response.body as { data: { recoveries: unknown } }).data.recoveries,
      ).toMatchObject([
        { recordsUntil: older.toISOString(), hasUncheckedTickets: true },
        {
          recordsUntil: RECORDS_UNTIL.toISOString(),
          hasUncheckedTickets: true,
        },
      ]);
    });
  });

  describe('checking an order', () => {
    it('A9: goes on as before when nothing has happened since', async () => {
      const { shop, staff: earlier } = await openShop();
      const ticket = await save(earlier, exampleOrder(shop));
      const { staff, owner } = await recover(shop);
      const actionId = randomUUID();
      const checked = await check(owner, ticket, 'as_recorded', actionId);

      expect(checked).toEqual({
        ...ticket,
        recovery: null,
        checks: [
          {
            actionId,
            result: 'as_recorded',
            recordsUntil: RECORDS_UNTIL.toISOString(),
            startedAt: expect.any(String) as string,
            staffName: 'Staff',
            checkedAt: expect.any(String) as string,
          },
        ],
      });

      await sendWork(staff, checked, 'Bed Cover', 'start').expect(200);
      await sendPayment(staff, checked).expect(200);
    });

    it('A9: records a payment since the backup', async () => {
      const opened = await openShop();
      const { ticket } = await setUp({ isPaid: false }, opened);
      const { staff, owner } = await recover(opened.shop);
      const actionId = randomUUID();
      const checked = await check(owner, ticket, 'paid', actionId);

      expect(checked).toMatchObject({
        recovery: null,
        payment: { actionId, amountIdr: 54_000 },
        collection: null,
        status: 'ready',
      });

      await expect(authorOf(actionId)).resolves.toEqual({
        membershipId: owner.membership.id,
        kind: 'ticket.check',
      });

      await expectRefusal(sendPayment(staff, checked), 409, 'ALREADY_PAID');
      await collect(staff, checked).expect(200);

      // 015 A12: nobody knows how or when the customer paid.
      const day = await owner.browser
        .get('/payments/daily')
        .query({ membershipId: owner.membership.id })
        .expect(200);

      const total = { count: 1, amountIdr: 54_000 };

      expect(day.body).toMatchObject({
        data: {
          total,
          methods: [{ method: null, ...total }],
          payments: [{ actionId, method: null, isFromCheck: true }],
        },
      });
    });

    it('A10: records that it was handed over', async () => {
      const opened = await openShop();

      const { ticket } = await setUp(
        { unfinished: ['Bed Cover'], isPaid: false },
        opened,
      );

      const { staff, owner } = await recover(opened.shop);
      const actionId = randomUUID();
      const checked = await check(owner, ticket, 'handed_over', actionId);
      const checkedAt = checked.checks[0]?.checkedAt;

      expect(checked).toMatchObject({
        status: 'collected',
        recovery: null,
        readyAt: checkedAt,
        payment: { actionId, amountIdr: 54_000, recordedAt: checkedAt },
        collection: { actionId, collectedAt: checkedAt },
      });

      expect(checked.lines).toEqual(
        ticket.lines.map((line) =>
          line.label === 'Bed Cover'
            ? {
                ...line,
                progress: 'ready',
                revision: line.revision + 1,
                completedAt: checkedAt,
              }
            : line,
        ),
      );

      for (const list of ['unfinished', 'awaiting-collection', 'unchecked']) {
        await expect(listed(staff, list)).resolves.toEqual([]);
      }

      await expect(authorOf(actionId)).resolves.toMatchObject({
        membershipId: owner.membership.id,
      });

      await expect(
        notDue(await signInStaff(opened.shop, ['owner'], 'remote')),
      ).resolves.toEqual([]);

      await expectRefusal(collect(staff, checked), 409, 'ALREADY_COLLECTED');
    });

    it('025 D16: knows an order that was out at the backup', async () => {
      const arrived = await deliveries.readyToLeave();
      const { shop } = arrived;

      const second = await save(
        arrived.staff,
        deliveries.orderTo(shop, arrived.near),
      );

      await finishDirectly(second, []);
      await pay(arrived.staff, second);

      const out = await deliveries.depart(arrived.staff, arrived.ticket);
      const stillOut = await deliveries.depart(arrived.staff, second);
      const { staff, owner } = await recover(shop);

      await expectRefusal(
        deliveries.sendResult(staff, out),
        409,
        'NOT_CHECKED',
      );

      const actionId = randomUUID();

      await expect(
        check(owner, out, 'handed_over', actionId),
      ).resolves.toMatchObject({
        status: 'collected',
        outAt: null,
        payment: out.payment,
        collection: { actionId },
        trips: [
          { outcome: { actionId, result: 'delivered', receivedBy: null } },
        ],
      });

      await expect(
        check(owner, stillOut, 'as_recorded'),
      ).resolves.toMatchObject({
        status: 'out_for_delivery',
        outAt: stillOut.outAt,
      });

      await expect(deliveries.endTrip(staff, stillOut)).resolves.toMatchObject({
        status: 'collected',
      });
    });

    it('A10: keeps the payment and ready time from the backup', async () => {
      const opened = await openShop();
      const { ticket } = await setUp({}, opened);
      const { owner } = await recover(opened.shop);
      const checked = await check(owner, ticket, 'handed_over');

      expect(checked.payment).toEqual(ticket.payment);
      expect(checked.readyAt).toBe(ticket.readyAt);
      expect(checked.lines).toEqual(ticket.lines);
    });

    it("A11: refuses what can't have happened", async () => {
      const opened = await openShop();
      const { shop, staff: earlier } = opened;
      const { ticket: paid } = await setUp({}, opened);
      const { ticket: held } = await setUp({}, opened);

      await sendHold(earlier, held).expect(200);

      const { staff, owner } = await recover(shop);
      const fresh = await save(staff, exampleOrder(shop));

      await expectRefusal(sendCheck(owner, paid, 'paid'), 409, 'ALREADY_PAID');

      await expectRefusal(
        sendCheck(owner, held, 'handed_over'),
        409,
        'ON_HOLD',
      );

      const { recovery, checks } = await reload(owner, held);

      expect({ recovery, checks }).toEqual({
        recovery: expect.any(Object) as object,
        checks: [],
      });

      await check(owner, paid, 'as_recorded');

      for (const ticket of [fresh, paid]) {
        const before = await stored(ticket);

        await expectRefusal(
          sendCheck(owner, ticket, 'handed_over'),
          409,
          'ALREADY_CHECKED',
        );

        await expect(stored(ticket)).resolves.toEqual(before);
      }
    });

    it('A12: counts once when it is sent many times', async () => {
      const opened = await openShop();
      const { ticket } = await setUp({ isPaid: false }, opened);
      const { owner } = await recover(opened.shop);
      const actionId = randomUUID();

      const responses = await Promise.all(
        Array.from({ length: 5 }, () =>
          sendCheck(owner, ticket, 'handed_over', actionId),
        ),
      );

      expect(responses.map(({ status }) => status)).toEqual(
        Array.from({ length: 5 }, () => 200),
      );

      const { payment, collection, checks } = await stored(ticket);

      expect([payment, collection, ...checks]).toMatchObject([
        { actionId },
        { actionId },
        { actionId },
      ]);

      await expectRefusal(
        sendCheck(owner, ticket, 'paid', actionId),
        409,
        'ACTION_CONTENT_MISMATCH',
      );
    });

    it('A12: counts the first of two that disagree', async () => {
      const opened = await openShop();
      const { ticket } = await setUp({ isPaid: false }, opened);
      const { owner } = await recover(opened.shop);
      const other = await signInOwner(opened.shop);

      const responses = await Promise.all([
        sendCheck(owner, ticket, 'handed_over'),
        sendCheck(other, ticket, 'as_recorded'),
      ]);

      expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);

      const { checks, payment, collection } = await stored(ticket);
      const isHandedOver = checks[0]?.result === 'handed_over';

      expect(checks).toHaveLength(1);
      expect(payment !== null).toBe(isHandedOver);
      expect(collection !== null).toBe(isHandedOver);
    });
  });
});
