import { randomUUID } from 'node:crypto';
import { addRateList } from '../scripts/trial-shop';
import {
  TICKET_REPOSITORY,
  type ITicketRepository,
} from '../src/database/interfaces';
import type { OperatingMode, StaffRole } from '../src/generated/prisma/client';
import {
  exampleOrder,
  useShopApp,
  type Staff,
  type TicketBody,
  type SignInPlace,
} from './shop-fixtures';
import { ticketSteps, type OpenedShop, type Preparation } from './ticket-steps';

const REASON = 'Weighed again';
const PAST = '2026-01-05T07:00:00.000Z';
const LATER = '2099-12-30T07:00:00.000Z';

type Correction = {
  actionId?: string;
  membershipId?: string;
  expectedRevision?: number;
  reason?: string;
  customerName?: string;
  customerPhone?: string | null;
  promisedAt?: string;
  lines?: unknown[];
};

type CancelRequest = {
  actionId?: string;
  expectedRevision?: number;
  reason?: string;
};

describe('Corrections and cancellation (e2e)', () => {
  const context = useShopApp();
  const { signInStaff, createShop, save } = context;
  const steps = ticketSteps(context);
  const { sendWork, work, pay, collect, reload } = steps;

  type OwnedShop = OpenedShop & {
    /** Has no other role. */
    owner: Staff;
  };

  let sharedShop: OwnedShop;

  async function openShop(): Promise<OwnedShop> {
    const opened = await steps.openShop();

    return { ...opened, owner: await signInStaff(opened.shop, ['owner']) };
  }

  beforeAll(async () => {
    sharedShop = await openShop();
  });

  /** A new unpaid ticket. Give it its own shop if the test changes the shop. */
  async function setUp(opened = sharedShop, changes: object = {}) {
    const ticket = await save(opened.staff, {
      ...exampleOrder(opened.shop),
      ...changes,
    });

    return { ...opened, ticket };
  }

  async function setUpWorked(preparation: Preparation, opened = sharedShop) {
    return { ...opened, ...(await steps.setUp(preparation, opened)) };
  }

  /** A new ticket, promised for a time that has passed since. */
  async function setUpLate(opened?: OwnedShop) {
    const prepared = await setUp(opened);

    await context.prisma.ticket.update({
      where: { id: prepared.ticket.id },
      data: { intakeAt: '2026-01-02T07:00:00.000Z', promisedAt: PAST },
    });

    return {
      ...prepared,
      ticket: await reload(prepared.staff, prepared.ticket),
    };
  }

  /** The lines of a correction, with new quantities by service. */
  function linesOf(
    { lines }: TicketBody,
    quantities: Record<string, number> = {},
  ) {
    return lines.map(({ id, label, quantity }) => ({
      lineId: id,
      quantity: quantities[label] ?? quantity,
    }));
  }

  function sendCorrection(
    { browser, membership }: Staff,
    ticket: TicketBody,
    changes: Correction,
  ) {
    return browser.post(`/tickets/${ticket.id}/correction`).send({
      actionId: randomUUID(),
      membershipId: membership.id,
      expectedRevision: ticket.revision,
      reason: REASON,
      customerName: ticket.customerName,
      customerPhone: ticket.customerPhone,
      promisedAt: ticket.promisedAt,
      lines: linesOf(ticket),
      ...changes,
    });
  }

  /** Corrects the 3 kg of Cuci Setrika to 4 kg, which adds Rp7,000. */
  const reweigh = (owner: Staff, ticket: TicketBody, actionId = randomUUID()) =>
    sendCorrection(owner, ticket, {
      actionId,
      lines: linesOf(ticket, { 'Cuci Setrika': 400 }),
    });

  async function correct(...request: Parameters<typeof sendCorrection>) {
    const response = await sendCorrection(...request).expect(200);

    return (response.body as { data: TicketBody }).data;
  }

  function sendCancellation(
    { browser, membership }: Staff,
    { id, revision }: Pick<TicketBody, 'id' | 'revision'>,
    changes: CancelRequest = {},
  ) {
    return browser.post(`/tickets/${id}/cancellation`).send({
      actionId: randomUUID(),
      membershipId: membership.id,
      expectedRevision: revision,
      reason: 'Changed their mind',
      ...changes,
    });
  }

  async function cancel(...request: Parameters<typeof sendCancellation>) {
    const response = await sendCancellation(...request).expect(200);

    return (response.body as { data: TicketBody }).data;
  }

  /** What the database holds about this ticket's corrections. */
  async function stored({ id }: Pick<TicketBody, 'id'>) {
    const { action, correction, lineCorrection, cancellation } = context.prisma;
    const where = { ticketId: id };
    const kind = { in: ['ticket.correct', 'ticket.cancel'] };

    return {
      actions: await action.count({ where: { ...where, kind } }),
      corrections: await correction.count({ where }),
      lines: await lineCorrection.count({ where }),
      cancellations: await cancellation.count({ where }),
    };
  }

  const NOTHING = { actions: 0, corrections: 0, lines: 0, cancellations: 0 };
  const REWEIGHED = { ...NOTHING, actions: 1, corrections: 1, lines: 1 };
  const CANCELLED = { ...NOTHING, actions: 1, cancellations: 1 };

  const codeOf = ({ body }: { body: unknown }) =>
    (body as { error: { code: string } }).error.code;

  async function expectRefusal(
    request: ReturnType<typeof sendCorrection>,
    status: number,
    code: string,
  ) {
    expect(codeOf(await request.expect(status))).toBe(code);
  }

  /** Sends both changes as this person. Neither may change anything. */
  async function expectBothRefused(
    person: Staff,
    ticket: TicketBody,
    status: number,
    code: string,
  ) {
    await expectRefusal(reweigh(person, ticket), status, code);
    await expectRefusal(sendCancellation(person, ticket), status, code);
    await expect(stored(ticket)).resolves.toEqual(NOTHING);
  }

  async function listed({ browser, membership }: Staff, list: string) {
    const response = await browser
      .get('/tickets')
      .query({ membershipId: membership.id, list })
      .expect(200);

    return (response.body as { data: { reference: string }[] }).data.map(
      ({ reference }) => reference,
    );
  }

  async function search({ browser, membership }: Staff, query: string) {
    const response = await browser
      .post('/tickets/search')
      .send({ membershipId: membership.id, query })
      .expect(200);

    return (response.body as { data: { reference: string }[] }).data;
  }

  describe('a correction', () => {
    it('prices a new weight at the rate from intake', async () => {
      const opened = await openShop();
      const { shop, staff, owner, ticket } = await setUp(opened);
      const actionId = randomUUID();

      expect(ticket).toMatchObject({
        revision: 1,
        corrections: [],
        cancellation: null,
      });

      await addRateList(context.prisma, shop, 2, { cuciSetrika: 8000 });

      const response = await reweigh(owner, ticket, actionId).expect(200);
      const corrected = (response.body as { data: TicketBody }).data;
      const [line, ...otherLines] = ticket.lines;

      const details = {
        customerName: 'Ibu Sari',
        customerPhone: null,
        promisedAt: ticket.promisedAt,
        discountIdr: 0,
      };

      expect(corrected).toEqual({
        ...ticket,
        revision: 2,
        totalIdr: 61_000,
        lines: [{ ...line, quantity: 400, amountIdr: 28_000 }, ...otherLines],
        corrections: [
          {
            actionId,
            revision: 2,
            reason: REASON,
            before: { ...details, totalIdr: 54_000 },
            after: { ...details, totalIdr: 61_000 },
            lines: [
              {
                lineId: line?.id,
                before: { quantity: 300, amountIdr: 21_000 },
                after: { quantity: 400, amountIdr: 28_000 },
              },
            ],
            staffName: 'Staff',
            correctedAt: expect.any(String) as string,
          },
        ],
      });

      await expect(reload(staff, ticket)).resolves.toEqual(corrected);
      await expect(stored(ticket)).resolves.toEqual(REWEIGHED);
    });

    it('replaces the customer and promise, also for search', async () => {
      const { staff, owner, ticket } = await setUp(await openShop(), {
        customerPhone: '0812 3456 7890',
      });

      const corrected = await correct(owner, ticket, {
        customerName: '  Ibu Santi ',
        customerPhone: '+62 813 1111 2222',
        promisedAt: LATER,
      });

      const values = {
        customerName: 'Ibu Santi',
        customerPhone: '+62 813 1111 2222',
        promisedAt: LATER,
      };

      expect(corrected).toMatchObject({
        ...values,
        totalIdr: 54_000,
        corrections: [
          {
            before: {
              customerName: 'Ibu Sari',
              customerPhone: '0812 3456 7890',
              promisedAt: ticket.promisedAt,
            },
            after: values,
            lines: [],
          },
        ],
      });

      const found = await Promise.all(
        ['santi', '0813 1111', 'sari', '0812 3456'].map((query) =>
          search(staff, query),
        ),
      );

      expect(found.map(({ length }) => length)).toEqual([1, 1, 0, 0]);
    });

    it('removes a phone number', async () => {
      const { staff, owner, ticket } = await setUp(await openShop(), {
        customerPhone: '0812 3456 7890',
      });

      const corrected = await correct(owner, ticket, { customerPhone: ' ' });

      expect(corrected.customerPhone).toBeNull();
      await expect(search(staff, '0812 3456')).resolves.toEqual([]);
    });

    it('rounds the new amount like at intake', async () => {
      const opened = await openShop();

      await addRateList(context.prisma, opened.shop, 2, { cuciSetrika: 7050 });

      const { owner, ticket } = await setUp(opened, { rateListVersion: 2 });

      const corrected = await correct(owner, ticket, {
        lines: linesOf(ticket, { 'Cuci Setrika': 1 }),
      });

      expect(corrected.lines[0]?.amountIdr).toBe(71);
      expect(corrected.totalIdr).toBe(33_071);
    });

    it.each<[string, (ticket: TicketBody) => Correction]>([
      ['a missing reason', () => ({ reason: undefined, customerName: 'Budi' })],
      ['an empty reason', () => ({ reason: '  ', customerName: 'Budi' })],
      [
        'a reason that is too long',
        () => ({ reason: 'x'.repeat(201), customerName: 'Budi' }),
      ],
      ['no change', () => ({})],
      ['a blank name', () => ({ customerName: ' ' })],
      ['a promise in the past', () => ({ promisedAt: PAST })],
      ['a quantity of 0', (ticket) => withBedCovers(ticket, 0)],
      ['1.5 pieces', (ticket) => withBedCovers(ticket, 1.5)],
      ['an amount too large', (ticket) => withBedCovers(ticket, 2_000_000)],
      [
        'a missing service',
        (ticket) => ({
          customerName: 'Pak Budi',
          lines: linesOf(ticket).slice(1),
        }),
      ],
      [
        'the same service twice',
        (ticket) => ({
          customerName: 'Pak Budi',
          lines: [...linesOf(ticket), linesOf(ticket)[0]],
        }),
      ],
      [
        'an unknown service',
        (ticket) => ({
          customerName: 'Pak Budi',
          lines: [
            { lineId: randomUUID(), quantity: 1 },
            ...linesOf(ticket).slice(1),
          ],
        }),
      ],
    ])('refuses %s', async (_, changesFor) => {
      const { staff, owner, ticket } = await setUp();

      await expectRefusal(
        sendCorrection(owner, ticket, changesFor(ticket)),
        400,
        'BAD_REQUEST',
      );

      await expect(reload(staff, ticket)).resolves.toEqual(ticket);
      await expect(stored(ticket)).resolves.toEqual(NOTHING);
    });

    const withBedCovers = (ticket: TicketBody, quantity: number) => ({
      lines: linesOf(ticket, { 'Bed Cover': quantity }),
    });

    it('leaves a promise that has passed as it is', async () => {
      const { staff, owner, ticket } = await setUpLate(await openShop());
      const response = await reweigh(owner, ticket).expect(200);

      expect(response.body).toMatchObject({ data: { promisedAt: PAST } });
      await expect(listed(staff, 'overdue')).resolves.toHaveLength(1);
    });

    it('takes a ticket off the overdue list with a new promise', async () => {
      const { staff, owner, ticket } = await setUpLate(await openShop());

      await expect(listed(staff, 'overdue')).resolves.toHaveLength(1);
      await correct(owner, ticket, { promisedAt: LATER });
      await expect(listed(staff, 'overdue')).resolves.toEqual([]);

      await expect(listed(staff, 'unfinished')).resolves.toEqual([
        ticket.reference,
      ]);
    });

    it('keeps the progress and the ready time', async () => {
      const { owner, ticket } = await setUpWorked({ isPaid: false });
      const response = await reweigh(owner, ticket).expect(200);
      const corrected = (response.body as { data: TicketBody }).data;

      expect(corrected.readyAt).not.toBeNull();
      expect(corrected.readyAt).toBe(ticket.readyAt);

      expect(corrected).toMatchObject({
        status: 'ready',
        lines: ticket.lines.map(({ progress, revision, completedAt }) => ({
          progress,
          revision,
          completedAt,
        })),
      });
    });

    it('is refused when someone else corrected the ticket first', async () => {
      const { staff, owner, ticket } = await setUp();
      const response = await reweigh(owner, ticket).expect(200);
      const { data: corrected } = response.body as { data: TicketBody };

      await expectRefusal(
        sendCorrection(owner, ticket, { customerName: 'Pak Budi' }),
        409,
        'TICKET_CHANGED',
      );

      await expectRefusal(
        sendCancellation(owner, ticket),
        409,
        'TICKET_CHANGED',
      );

      await expect(reload(staff, ticket)).resolves.toEqual(corrected);

      const again = await correct(owner, corrected, {
        customerName: 'Pak Budi',
      });

      expect(again.corrections.map(({ revision }) => revision)).toEqual([3, 2]);
    });

    it('leaves the customer of a lost ticket alone', async () => {
      const { staff, owner, ticket } = await setUp();

      const hold = (kind: string) =>
        staff.browser.post(`/tickets/${ticket.id}/holds`).send({
          actionId: randomUUID(),
          membershipId: staff.membership.id,
          kind,
          reason: 'Says the ticket was washed',
        });

      await hold('dispute').expect(200);

      const renamed = await correct(owner, ticket, {
        customerPhone: '0812 3456 7890',
      });

      await hold('lost_ticket').expect(200);

      for (const changes of [
        { customerPhone: '0899 9999 9999' },
        { customerPhone: null },
        { customerName: 'Pak Budi' },
      ]) {
        await expectRefusal(
          sendCorrection(owner, renamed, changes),
          409,
          'ON_HOLD',
        );
      }

      const response = await reweigh(owner, renamed).expect(200);

      expect(response.body).toMatchObject({
        data: {
          totalIdr: 61_000,
          customerPhone: '0812 3456 7890',
          holds: [{ resolution: null }, { resolution: null }],
        },
      });
    });

    it('makes an open payment question out of date', async () => {
      const { staff, owner, ticket } = await setUp();
      const response = await reweigh(owner, ticket).expect(200);
      const { data: corrected } = response.body as { data: TicketBody };

      const oldAmount = staff.browser.post(`/tickets/${ticket.id}/payment`);

      await expectRefusal(
        oldAmount.send({
          actionId: randomUUID(),
          membershipId: staff.membership.id,
          amountIdr: ticket.totalIdr,
          method: 'cash',
        }),
        400,
        'BAD_REQUEST',
      );

      await expect(reload(staff, ticket)).resolves.toEqual(corrected);

      await expect(pay(staff, corrected)).resolves.toMatchObject({
        payment: { amountIdr: 61_000 },
      });
    });
  });

  describe('a cancellation', () => {
    it('ends the ticket and keeps its history', async () => {
      const { staff, owner, ticket } = await setUpLate(await openShop());
      const actionId = randomUUID();

      await work(staff, ticket, 'Bed Cover', 'start');

      const worked = await reload(staff, ticket);

      const cancelled = await cancel(owner, worked, { actionId });

      expect(cancelled).toEqual({
        ...worked,
        status: 'cancelled',
        cancellation: {
          actionId,
          reason: 'Changed their mind',
          refundMethod: null,
          staffName: 'Staff',
          cancelledAt: expect.any(String) as string,
        },
      });

      expect(
        Date.parse(cancelled.cancellation?.cancelledAt ?? ''),
      ).toBeGreaterThan(Date.parse(worked.changes[0]?.changedAt ?? ''));

      for (const list of ['unfinished', 'overdue', 'awaiting-collection']) {
        await expect(listed(staff, list)).resolves.toEqual([]);
      }

      await expect(search(staff, 'sari')).resolves.toEqual([
        expect.objectContaining({
          reference: ticket.reference,
          status: 'cancelled',
          cancelledAt: cancelled.cancellation?.cancelledAt,
          isOverdue: false,
        }),
      ]);
    });

    it('takes a ready ticket off its list', async () => {
      const opened = await openShop();

      const { staff, owner, ticket } = await setUpWorked(
        { isPaid: false },
        opened,
      );

      await expect(listed(staff, 'awaiting-collection')).resolves.toHaveLength(
        1,
      );

      await cancel(owner, ticket);

      await expect(listed(staff, 'awaiting-collection')).resolves.toEqual([]);
    });

    it('stops every later change', async () => {
      const { staff, owner, ticket } = await setUp();
      const { id, totalIdr } = ticket;
      const holdId = randomUUID();

      const send = ({ browser, membership }: Staff, path: string, body = {}) =>
        browser.post(`/tickets/${id}/${path}`).send({
          actionId: randomUUID(),
          membershipId: membership.id,
          ...body,
        });

      const dispute = { kind: 'dispute', reason: 'Stained' };

      await send(staff, 'holds', { ...dispute, actionId: holdId }).expect(200);

      const cancelled = await cancel(owner, ticket);

      const attempts = [
        sendWork(staff, ticket, 'Bed Cover', 'start'),
        send(staff, 'payment', { amountIdr: totalIdr, method: 'cash' }),
        collect(staff, ticket),
        send(staff, 'holds', { kind: 'lost_ticket', reason: 'Lost' }),
        send(owner, `holds/${holdId}/resolution`, { note: 'Agreed' }),
        reweigh(owner, ticket),
        sendCancellation(owner, ticket),
      ];

      for (const attempt of attempts) {
        await expectRefusal(attempt, 409, 'CANCELLED');
      }

      // An open hold no longer matters, and search doesn't show it.
      await expect(reload(staff, ticket)).resolves.toEqual(cancelled);
      expect(cancelled.holds).toMatchObject([{ resolution: null }]);

      const found = await search(staff, ticket.reference);

      expect(found).toMatchObject([{ isOnHold: false }]);
    });

    it('never frees the reference', async () => {
      const { shop, staff, owner, ticket } = await setUp(await openShop());

      await cancel(owner, ticket);

      const next = await save(staff, exampleOrder(shop));

      expect([ticket.reference, next.reference]).toEqual(['W-0001', 'W-0002']);
    });

    it.each([
      ['a missing reason', { reason: undefined }],
      ['an empty reason', { reason: '  ' }],
      ['a missing revision', { expectedRevision: undefined }],
    ])('refuses %s', async (_, changes) => {
      const { owner, ticket } = await setUp();

      await expectRefusal(
        sendCancellation(owner, ticket, changes),
        400,
        'BAD_REQUEST',
      );

      await expect(stored(ticket)).resolves.toEqual(NOTHING);
    });
  });

  describe('a paid ticket', () => {
    it('stays as it is', async () => {
      const { owner, ticket } = await setUpWorked({});

      await expectBothRefused(owner, ticket, 409, 'ALREADY_PAID');
    });

    it('stays as it is once collected', async () => {
      const { staff, owner, ticket } = await setUpWorked({});

      await collect(staff, ticket).expect(200);
      await expectBothRefused(owner, ticket, 409, 'ALREADY_COLLECTED');
    });
  });

  describe('at the same moment', () => {
    /** Sends both 20 times over, and each goes first half the time. */
    async function race(
      rounds: () => Promise<{
        requests: (() => ReturnType<typeof sendCorrection>)[];
        check: (codes: (string | null)[]) => Promise<void>;
      }>,
    ) {
      for (let round = 0; round < 20; round += 1) {
        const { requests, check } = await rounds();
        const isReversed = round % 2 === 1;

        const responses = await Promise.all(
          (isReversed ? [...requests].reverse() : requests).map((send) =>
            send(),
          ),
        );

        const codes = responses.map((response) =>
          response.status === 200 ? null : codeOf(response),
        );

        await check(isReversed ? codes.reverse() : codes);
      }
    }

    const sendPayment = (staff: Staff, { id, totalIdr }: TicketBody) =>
      staff.browser.post(`/tickets/${id}/payment`).send({
        actionId: randomUUID(),
        membershipId: staff.membership.id,
        amountIdr: totalIdr,
        method: 'cash',
      });

    it('never pays the old total of a corrected ticket', async () => {
      const winners = new Set<string>();

      await race(async () => {
        const { staff, owner, ticket } = await setUp();

        return {
          requests: [
            () => sendPayment(staff, ticket),
            () => reweigh(owner, ticket),
          ],
          check: async (codes) => {
            const { payment, totalIdr } = await reload(staff, ticket);

            if (payment) {
              winners.add('payment');
              expect(codes).toEqual([null, 'ALREADY_PAID']);
              expect([payment.amountIdr, totalIdr]).toEqual([54_000, 54_000]);
            } else {
              winners.add('correction');
              expect(codes).toEqual(['BAD_REQUEST', null]);
              expect(totalIdr).toBe(61_000);
            }
          },
        };
      });

      expect(winners).toEqual(new Set(['payment', 'correction']));
    }, 60_000);

    it('never pays a cancelled ticket', async () => {
      const winners = new Set<string>();

      await race(async () => {
        const { staff, owner, ticket } = await setUp();

        return {
          requests: [
            () => sendPayment(staff, ticket),
            () => sendCancellation(owner, ticket),
          ],
          check: async (codes) => {
            const { payment, cancellation } = await reload(staff, ticket);

            winners.add(payment ? 'payment' : 'cancellation');

            expect(codes).toEqual(
              payment ? [null, 'ALREADY_PAID'] : ['CANCELLED', null],
            );

            expect(payment === null).toBe(cancellation !== null);
          },
        };
      });

      expect(winners).toEqual(new Set(['payment', 'cancellation']));
    }, 60_000);

    it('always ends cancelled when work is finished too', async () => {
      const finishes = new Set<string | null | undefined>();

      await race(async () => {
        const { staff, owner, ticket } = await setUpWorked({
          unfinished: ['Bed Cover'],
          isPaid: false,
        });

        return {
          requests: [
            () => sendWork(staff, ticket, 'Bed Cover', 'finish'),
            () => sendCancellation(owner, ticket),
          ],
          check: async ([finish, cancellation]) => {
            const { status, changes } = await reload(staff, ticket);

            finishes.add(finish);
            expect(cancellation).toBeNull();
            expect(status).toBe('cancelled');
            expect(changes).toHaveLength(finish === null ? 1 : 0);
          },
        };
      });

      expect(finishes).toEqual(new Set([null, 'CANCELLED']));
    }, 60_000);

    it('answers every copy of one request alike', async () => {
      const { owner, ticket } = await setUp();
      const correctionId = randomUUID();
      const copies = [1, 2, 3];

      const corrected = await Promise.all(
        copies.map(() => reweigh(owner, ticket, correctionId).expect(200)),
      );

      const [first, ...others] = corrected.map(
        ({ body }) => (body as { data: TicketBody }).data,
      );

      expect(others).toEqual([first, first]);
      await expect(stored(ticket)).resolves.toEqual(REWEIGHED);

      for (const changes of [
        { reason: 'Another reason' },
        { customerName: 'Pak Budi' },
        { customerPhone: '0812 3456 7890' },
        { promisedAt: LATER },
        { expectedRevision: 2 },
        { lines: linesOf(ticket, { 'Cuci Setrika': 500 }) },
      ]) {
        await expectRefusal(
          sendCorrection(owner, ticket, {
            lines: linesOf(ticket, { 'Cuci Setrika': 400 }),
            actionId: correctionId,
            ...changes,
          }),
          409,
          'ACTION_CONTENT_MISMATCH',
        );
      }

      const actionId = randomUUID();
      const latest = { id: ticket.id, revision: 2 };

      const cancelled = await Promise.all(
        copies.map(() => cancel(owner, latest, { actionId })),
      );

      expect(cancelled[1]).toEqual(cancelled[0]);
      expect(cancelled[2]).toEqual(cancelled[0]);

      await expectRefusal(
        sendCancellation(owner, latest, { actionId, reason: 'Another reason' }),
        409,
        'ACTION_CONTENT_MISMATCH',
      );

      await expect(stored(ticket)).resolves.toEqual({
        ...REWEIGHED,
        actions: 2,
        cancellations: 1,
      });
    });
  });

  describe('access', () => {
    it.each<[string, StaffRole[], SignInPlace]>([
      ['processing staff', ['processing'], 'shop'],
      ['a remote owner', ['owner', 'counter'], 'remote'],
      [
        'an owner elsewhere with only a password',
        ['owner', 'counter'],
        'password only elsewhere',
      ],
    ])('refuses %s', async (_, roles, kind) => {
      const { shop, ticket } = await setUp();
      const person = await signInStaff(shop, roles, kind);

      await expectBothRefused(person, ticket, 403, 'FORBIDDEN');
    });

    it('refuses an expired session', async () => {
      const { owner, ticket } = await setUp(await openShop());

      await context.prisma.session.update({
        where: { id: owner.sessionId },
        data: { expiresAt: new Date('2020-01-01T00:00:00Z') },
      });

      await expectBothRefused(owner, ticket, 401, 'UNAUTHORIZED');
    });

    it.each([
      ['another provider', false],
      ['the same provider', true],
    ])('hides a ticket from another shop of %s', async (_, isSameProvider) => {
      const { shop, ticket } = await setUp();
      const providerId = isSameProvider ? shop.shop.providerId : undefined;

      const stranger = await signInStaff(await createShop(providerId), [
        'owner',
      ]);

      await expectBothRefused(stranger, ticket, 404, 'NOT_FOUND');
    });

    it("records nothing from a colleague's page", async () => {
      const { shop, owner, ticket } = await setUp();
      const { browser } = await signInStaff(shop, ['owner']);

      // Both pages share the browser, so its session is now the colleague's.
      await expectBothRefused(
        { ...owner, browser },
        ticket,
        409,
        'SESSION_CHANGED',
      );
    });

    it.each<OperatingMode>(['mobile', 'hybrid'])(
      'refuses the server as the authority of a %s shop',
      async (operatingMode) => {
        const { shop, owner, ticket } = await setUp(await openShop());

        await context.prisma.shop.update({
          where: { id: shop.shop.id },
          data: { operatingMode },
        });

        await expectBothRefused(owner, ticket, 403, 'FORBIDDEN');
      },
    );
  });

  describe('the database itself', () => {
    it('keeps nothing when saving fails halfway', async () => {
      const { shop, staff, owner, ticket } = await setUp();
      const { providerId, id: shopId } = shop.shop;
      const { customerName, customerPhone, totalIdr } = ticket;
      const failure = new Error('The database went away');

      const before = {
        customerName,
        customerPhone,
        promisedAt: new Date(ticket.promisedAt),
        totalIdr,
        discountIdr: 0,
      };

      const attempt = context.app
        .get<ITicketRepository>(TICKET_REPOSITORY)
        .runTicketChange(async (change) => {
          const corrected = await change.saveCorrection(
            { providerId, shopId },
            {
              ticketId: ticket.id,
              revision: 2,
              reason: REASON,
              before,
              after: { ...before, totalIdr: 61_000 },
              customerPhoneDigits: null,
              lines: [
                {
                  lineId: ticket.lines[0]?.id ?? '',
                  before: { quantity: 300, amountIdr: 21_000 },
                  after: { quantity: 400, amountIdr: 28_000 },
                },
              ],
              correctedAt: new Date(),
              action: {
                actionId: randomUUID(),
                kind: 'ticket.correct',
                fingerprint: 'test',
                membershipId: owner.membership.id,
                sessionId: owner.sessionId,
              },
            },
          );

          expect(corrected.totalIdr).toBe(61_000);

          throw failure;
        });

      await expect(attempt).rejects.toBe(failure);
      await expect(reload(staff, ticket)).resolves.toEqual(ticket);
      await expect(stored(ticket)).resolves.toEqual(NOTHING);
    });

    it('refuses a ticket that is both cancelled and collected', async () => {
      const { staff, ticket } = await setUpWorked({});

      await collect(staff, ticket).expect(200);

      await expect(
        context.prisma.ticket.update({
          where: { id: ticket.id },
          data: { cancelledAt: new Date() },
        }),
      ).rejects.toThrow('ticket_cancelled_collected_check');
    });

    it('refuses a second cancellation', async () => {
      const { shop, staff, owner, ticket } = await setUp();
      const worked = await work(staff, ticket, 'Bed Cover', 'start');

      await cancel(owner, worked);

      await expect(
        context.prisma.cancellation.create({
          data: {
            providerId: shop.shop.providerId,
            shopId: shop.shop.id,
            ticketId: ticket.id,
            actionId: worked.changes[0]?.actionId ?? '',
            reason: REASON,
          },
        }),
      ).rejects.toMatchObject({ code: 'P2002' });

      await expect(stored(ticket)).resolves.toEqual(CANCELLED);
    });
  });
});
