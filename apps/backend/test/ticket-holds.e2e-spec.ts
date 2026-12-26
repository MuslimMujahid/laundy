import { randomUUID } from 'node:crypto';
import {
  TICKET_REPOSITORY,
  type ITicketRepository,
} from '../src/database/interfaces';
import type {
  HoldKind,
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
import { ticketSteps, type OpenedShop, type Preparation } from './ticket-steps';

const REASON = 'Says the ticket was washed';
const NOTE = 'Showed a photo of the ticket';

type HoldRequest = { kind?: HoldKind; reason?: string; actionId?: string };

type Resolution = {
  note?: string;
  proof?: string;
  actionId?: string;
};

describe('Holds (e2e)', () => {
  const context = useShopApp();
  const { signInStaff, createShop } = context;
  const steps = ticketSteps(context);
  const { sendWork, pay, collect, reload } = steps;

  function newestHold({ holds: [newest] }: TicketBody) {
    if (!newest) {
      throw new Error('This ticket has no hold');
    }

    return newest;
  }

  type HoldShop = OpenedShop & {
    /** Has no other role. */
    owner: Staff;
  };

  let sharedShop: HoldShop;

  async function openShop(): Promise<HoldShop> {
    const opened = await steps.openShop();

    return { ...opened, owner: await signInStaff(opened.shop, ['owner']) };
  }

  beforeAll(async () => {
    sharedShop = await openShop();
  });

  /** A new ticket. Give it its own shop if the test changes the shop. */
  async function setUp(preparation?: Preparation, opened = sharedShop) {
    return { ...opened, ...(await steps.setUp(preparation, opened)) };
  }

  async function setUpHeld(kind: HoldKind = 'lost_ticket', opened?: HoldShop) {
    const prepared = await setUp({}, opened);
    const held = await hold(prepared.staff, prepared.ticket, { kind });

    return { ...prepared, ticket: held, holdId: newestHold(held).actionId };
  }

  function sendHold(
    { browser, membership }: Staff,
    { id }: Pick<TicketBody, 'id'>,
    {
      kind = 'lost_ticket',
      reason = REASON,
      actionId = randomUUID(),
    }: HoldRequest = {},
  ) {
    return browser
      .post(`/tickets/${id}/holds`)
      .send({ actionId, membershipId: membership.id, kind, reason });
  }

  async function hold(...request: Parameters<typeof sendHold>) {
    const response = await sendHold(...request).expect(200);

    return (response.body as { data: TicketBody }).data;
  }

  function sendResolution(
    { browser, membership }: Staff,
    { id }: Pick<TicketBody, 'id'>,
    holdId: string,
    { actionId = randomUUID(), ...body }: Resolution = {
      note: NOTE,
      proof: 'ticket_copy',
    },
  ) {
    return browser
      .post(`/tickets/${id}/holds/${holdId}/resolution`)
      .send({ actionId, membershipId: membership.id, ...body });
  }

  async function resolve(...request: Parameters<typeof sendResolution>) {
    const response = await sendResolution(...request).expect(200);

    return (response.body as { data: TicketBody }).data;
  }

  /** What the database holds about this ticket's holds. */
  async function stored({ id }: Pick<TicketBody, 'id'>) {
    const { hold: holds, action, ticket } = context.prisma;
    const scope = { ticketId: id };

    return {
      holds: await holds.count({ where: scope }),
      open: await holds.count({ where: { ...scope, resolvedActionId: null } }),
      actions: await action.count({
        where: {
          ...scope,
          kind: { in: ['ticket.hold', 'ticket.resolve-hold'] },
        },
      }),
      counted: (await ticket.findUniqueOrThrow({ where: { id } }))
        .openHoldCount,
    };
  }

  const NONE = { holds: 0, open: 0, actions: 0, counted: 0 };
  const OPEN = { holds: 1, open: 1, actions: 1, counted: 1 };
  const SETTLED = { holds: 1, open: 0, actions: 2, counted: 0 };

  const codeOf = ({ body }: { body: unknown }) =>
    (body as { error: { code: string } }).error.code;

  async function expectRefusal(
    request: ReturnType<typeof sendHold>,
    status: number,
    code: string,
  ) {
    expect(codeOf(await request.expect(status))).toBe(code);
  }

  it('stops the collection until the owner has settled it', async () => {
    const { staff, owner, ticket } = await setUp();
    const holdId = randomUUID();
    const settledId = randomUUID();

    expect(ticket.holds).toEqual([]);

    const held = await hold(staff, ticket, { actionId: holdId });

    expect(held).toEqual({
      ...ticket,
      holds: [
        {
          actionId: holdId,
          kind: 'lost_ticket',
          reason: REASON,
          staffName: 'Staff',
          openedAt: expect.any(String) as string,
          resolution: null,
        },
      ],
    });

    await expectRefusal(collect(staff, ticket), 409, 'ON_HOLD');
    await expect(stored(ticket)).resolves.toEqual(OPEN);

    const settled = await resolve(owner, ticket, holdId, {
      actionId: settledId,
      note: NOTE,
      proof: 'ticket_copy',
    });

    // It gives back the option to collect, and does nothing else.
    expect(settled).toEqual({
      ...ticket,
      holds: [
        {
          ...held.holds[0],
          resolution: {
            actionId: settledId,
            note: NOTE,
            proof: 'ticket_copy',
            staffName: 'Staff',
            resolvedAt: expect.any(String) as string,
          },
        },
      ],
    });

    const { openedAt, resolution } = newestHold(settled);

    expect(Date.parse(openedAt)).toBeGreaterThan(
      Date.parse(ticket.payment?.recordedAt ?? ''),
    );

    expect(Date.parse(resolution?.resolvedAt ?? '')).toBeGreaterThan(
      Date.parse(openedAt),
    );

    await expect(reload(staff, ticket)).resolves.toEqual(settled);
    await expect(stored(ticket)).resolves.toEqual(SETTLED);
    await collect(staff, ticket).expect(200);
  });

  it('comes before what else is missing for a collection', async () => {
    const { staff, ticket } = await setUp({
      unfinished: ['Bed Cover'],
      isPaid: false,
    });

    await hold(staff, ticket);
    await expectRefusal(collect(staff, ticket), 409, 'ON_HOLD');
  });

  it('changes nothing about services and payment', async () => {
    const { staff, ticket } = await setUp({
      unfinished: ['Bed Cover'],
      isPaid: false,
    });

    await hold(staff, ticket);
    await sendWork(staff, ticket, 'Bed Cover', 'finish').expect(200);

    const paid = await pay(staff, ticket);

    expect(paid).toMatchObject({
      status: 'ready',
      payment: { amountIdr: 54_000 },
      holds: [{ resolution: null }],
    });

    await expectRefusal(collect(staff, ticket), 409, 'ON_HOLD');
  });

  it('marks the ticket in lists and search', async () => {
    const { staff, owner, ticket, holdId } = await setUpHeld(
      'lost_ticket',
      await openShop(),
    );

    const opened = { membershipId: staff.membership.id };

    const marks = async () => {
      const list = await staff.browser
        .get('/tickets')
        .query({ ...opened, list: 'awaiting-collection' })
        .expect(200);

      const found = await staff.browser
        .post('/tickets/search')
        .send({ ...opened, query: 'sari' })
        .expect(200);

      return [list, found].flatMap(({ body }) =>
        (body as { data: { isOnHold: boolean }[] }).data.map(
          ({ isOnHold }) => isOnHold,
        ),
      );
    };

    await expect(marks()).resolves.toEqual([true, true]);
    await resolve(owner, ticket, holdId);
    await expect(marks()).resolves.toEqual([false, false]);
  });

  describe('settling a hold', () => {
    it.each<[string, Resolution]>([
      ['a lost ticket without a proof', { note: NOTE }],
      ['a name as the proof', { note: NOTE, proof: 'name' }],
      ['a missing note', { proof: 'ticket_copy' }],
      ['an empty note', { note: '  ', proof: 'ticket_copy' }],
      ['a phone check without a number', { note: NOTE, proof: 'phone_check' }],
    ])('refuses %s', async (_, resolution) => {
      const { staff, owner, ticket, holdId } = await setUpHeld();

      await expectRefusal(
        sendResolution(owner, ticket, holdId, resolution),
        400,
        'BAD_REQUEST',
      );

      await expect(stored(ticket)).resolves.toEqual(OPEN);
      await expectRefusal(collect(staff, ticket), 409, 'ON_HOLD');
    });

    it('accepts a check of the phone number on the ticket', async () => {
      const { owner, ticket, holdId } = await setUpHeld();

      await context.prisma.ticket.update({
        where: { id: ticket.id },
        data: { customerPhone: '0812 3456 7890' },
      });

      const settled = await resolve(owner, ticket, holdId, {
        note: 'Phone rang at the counter',
        proof: 'phone_check',
      });

      expect(newestHold(settled).resolution?.proof).toBe('phone_check');
    });

    it('takes a dispute without a proof only', async () => {
      const { owner, ticket, holdId } = await setUpHeld('dispute');
      const note = 'Agreed on a new wash';

      await expectRefusal(
        sendResolution(owner, ticket, holdId, { note, proof: 'ticket_copy' }),
        400,
        'BAD_REQUEST',
      );

      const settled = await resolve(owner, ticket, holdId, { note });

      expect(newestHold(settled).resolution).toMatchObject({
        note,
        proof: null,
      });
    });

    it('is needed for each of several holds', async () => {
      const { staff, owner, ticket, holdId } = await setUpHeld();
      const both = await hold(staff, ticket, { kind: 'dispute' });

      expect(both.holds.map(({ kind }) => kind)).toEqual([
        'dispute',
        'lost_ticket',
      ]);

      await resolve(owner, ticket, holdId);
      await expectRefusal(collect(staff, ticket), 409, 'ON_HOLD');

      await resolve(owner, ticket, newestHold(both).actionId, {
        note: 'Agreed',
      });

      await collect(staff, ticket).expect(200);
    });

    it('happens once, and leaves room for a new hold', async () => {
      const { staff, owner, ticket, holdId } = await setUpHeld();
      const settled = await resolve(owner, ticket, holdId);

      await expectRefusal(
        sendResolution(owner, ticket, holdId, {
          note: 'Something else',
          proof: 'ticket_copy',
        }),
        409,
        'HOLD_RESOLVED',
      );

      await expect(reload(staff, ticket)).resolves.toEqual(settled);

      const again = await hold(staff, ticket, { reason: 'Lost it again' });

      expect(again.holds).toEqual([
        expect.objectContaining({ reason: 'Lost it again', resolution: null }),
        settled.holds[0],
      ]);

      await expectRefusal(collect(staff, ticket), 409, 'ON_HOLD');
    });
  });

  describe('more than one attempt', () => {
    it('keeps one open hold of each kind', async () => {
      const { staff, owner, ticket } = await setUp();

      const responses = await Promise.all(
        [staff, owner, staff, owner].map((person) => sendHold(person, ticket)),
      );

      const refused = responses.filter(({ status }) => status !== 200);

      expect(refused.map(({ status }) => status)).toEqual([409, 409, 409]);
      expect(new Set(refused.map(codeOf))).toEqual(new Set(['ALREADY_HELD']));
      await expect(stored(ticket)).resolves.toEqual(OPEN);
    });

    it('answers every copy of one request alike', async () => {
      const { staff, owner, ticket } = await setUp();
      const actionId = randomUUID();
      const copies = [1, 2, 3];

      const held = await Promise.all(
        copies.map(() => hold(staff, ticket, { actionId })),
      );

      expect(held[1]).toEqual(held[0]);
      expect(held[2]).toEqual(held[0]);

      await expectRefusal(
        sendHold(staff, ticket, { actionId, reason: 'Another reason' }),
        409,
        'ACTION_CONTENT_MISMATCH',
      );

      const resolution = {
        actionId: randomUUID(),
        note: NOTE,
        proof: 'ticket_copy',
      };

      const settled = await Promise.all(
        copies.map(() => resolve(owner, ticket, actionId, resolution)),
      );

      expect(settled[1]).toEqual(settled[0]);
      expect(settled[2]).toEqual(settled[0]);

      await expectRefusal(
        sendResolution(owner, ticket, actionId, {
          ...resolution,
          note: 'Another note',
        }),
        409,
        'ACTION_CONTENT_MISMATCH',
      );

      await expect(stored(ticket)).resolves.toEqual(SETTLED);
    });
  });

  describe('a collection', () => {
    it('leaves nothing to hold', async () => {
      const { staff, ticket } = await setUp();

      await collect(staff, ticket).expect(200);
      await expectRefusal(sendHold(staff, ticket), 409, 'ALREADY_COLLECTED');
      await expect(stored(ticket)).resolves.toEqual(NONE);
    });

    it('never wins together with a hold', async () => {
      const { staff, ticket } = await setUp();
      const { hold: holds, collection, ticket: tickets } = context.prisma;
      const outcomes = new Set<string | undefined>();
      const where = { ticketId: ticket.id };

      // Undoes a round directly, because the API never can.
      const reset = () =>
        context.prisma.$transaction([
          holds.deleteMany({ where }),
          collection.deleteMany({ where }),
          tickets.update({
            where: { id: ticket.id },
            data: { collectedAt: null, openHoldCount: 0 },
          }),
        ]);

      for (let round = 0; round < 20; round += 1) {
        const requests = [
          () => collect(staff, ticket),
          () => sendHold(staff, ticket),
        ];

        // Each side goes first half the time.
        const responses = await Promise.all(
          (round % 2 === 0 ? requests : requests.reverse()).map((send) =>
            send(),
          ),
        );

        const [refusal, ...others] = responses
          .filter(({ status }) => status !== 200)
          .map(codeOf);

        expect(others).toEqual([]);

        const { status, holds: open } = await reload(staff, ticket);

        expect({ status, open: open.length }).toEqual(
          refusal === 'ON_HOLD'
            ? { status: 'ready', open: 1 }
            : { status: 'collected', open: 0 },
        );

        outcomes.add(refusal);
        await reset();
      }

      expect(outcomes).toEqual(new Set(['ON_HOLD', 'ALREADY_COLLECTED']));
    }, 30_000);
  });

  describe('access', () => {
    /** Sends both changes as this person. Neither may change anything. */
    async function expectBothRefused(
      person: Staff,
      { ticket, holdId }: Awaited<ReturnType<typeof setUpHeld>>,
      status: number,
      code: string,
    ) {
      await expectRefusal(
        sendHold(person, ticket, { kind: 'dispute' }),
        status,
        code,
      );

      await expectRefusal(sendResolution(person, ticket, holdId), status, code);
      await expect(stored(ticket)).resolves.toEqual(OPEN);
    }

    it.each<[string, StaffRole[], SignInPlace]>([
      ['processing-only staff', ['processing'], 'shop'],
      ['a remote owner', ['owner', 'counter'], 'remote'],
      ['remote counter staff', ['counter'], 'remote'],
      [
        'someone elsewhere with only a password',
        ['owner', 'counter'],
        'password only elsewhere',
      ],
    ])('refuses %s', async (_, roles, kind) => {
      const prepared = await setUpHeld();
      const person = await signInStaff(prepared.shop, roles, kind);

      await expectBothRefused(person, prepared, 403, 'FORBIDDEN');
    });

    it('lets only the owner settle a hold', async () => {
      const { staff, ticket, holdId } = await setUpHeld();

      await expectRefusal(
        sendResolution(staff, ticket, holdId),
        403,
        'FORBIDDEN',
      );

      await expect(stored(ticket)).resolves.toEqual(OPEN);
    });

    it('refuses an expired session', async () => {
      const prepared = await setUpHeld('lost_ticket', await openShop());

      const { owner } = prepared;

      await context.prisma.session.update({
        where: { id: owner.sessionId },
        data: { expiresAt: new Date('2020-01-01T00:00:00Z') },
      });

      await expectBothRefused(owner, prepared, 401, 'UNAUTHORIZED');
    });

    it.each([
      ['another provider', false],
      ['the same provider', true],
    ])('hides a ticket from another shop of %s', async (_, isSameProvider) => {
      const prepared = await setUpHeld();
      const { providerId } = prepared.shop.shop;

      const stranger = await signInStaff(
        await createShop(isSameProvider ? providerId : undefined),
        ['owner', 'counter'],
      );

      await expectBothRefused(stranger, prepared, 404, 'NOT_FOUND');
    });

    it('finds a hold only through its own ticket', async () => {
      const { staff, owner, shop, holdId, ticket } = await setUpHeld();

      const other = await context.save(staff, {
        ...exampleOrder(shop),
        customerName: 'Pak Budi',
      });

      await expectRefusal(
        sendResolution(owner, other, holdId),
        404,
        'NOT_FOUND',
      );

      await expect(stored(ticket)).resolves.toEqual(OPEN);
    });

    it("records nothing from a colleague's page", async () => {
      const prepared = await setUpHeld();
      const { browser } = await signInStaff(prepared.shop, ['owner']);

      // Both pages share the browser, so its session is now the colleague's.
      await expectBothRefused(
        { ...prepared.owner, browser },
        prepared,
        409,
        'SESSION_CHANGED',
      );
    });

    it.each<OperatingMode>(['mobile', 'hybrid'])(
      'refuses the server as the authority of a %s shop',
      async (operatingMode) => {
        const prepared = await setUpHeld('lost_ticket', await openShop());

        await context.prisma.shop.update({
          where: { id: prepared.shop.shop.id },
          data: { operatingMode },
        });

        await expectBothRefused(prepared.owner, prepared, 403, 'FORBIDDEN');
      },
    );

    it('lets an owner read at the shop, and only there', async () => {
      const { shop, staff, ticket, owner } = await setUpHeld();
      const remote = await signInStaff(shop, ['owner'], 'remote');

      const read = ({ browser, membership }: Staff, status: number) => {
        const opened = { membershipId: membership.id };

        return Promise.all([
          browser
            .get('/tickets')
            .query({ ...opened, list: 'unfinished' })
            .expect(status),
          browser
            .post('/tickets/search')
            .send({ ...opened, query: 'sari' })
            .expect(status),
          browser
            .get(`/tickets/by-reference/${ticket.reference}`)
            .expect(status),
        ]);
      };

      const [, , found] = await read(owner, 200);

      expect(found.body).toEqual({ data: await reload(staff, ticket) });
      await read(remote, 403);

      await expectRefusal(collect(owner, ticket), 403, 'FORBIDDEN');

      await expectRefusal(
        sendWork(owner, ticket, 'Bed Cover', 'reopen'),
        403,
        'FORBIDDEN',
      );
    });
  });

  describe('the database itself', () => {
    it('keeps nothing when saving fails halfway', async () => {
      const { shop, staff, ticket } = await setUp();
      const { providerId, id: shopId } = shop.shop;
      const failure = new Error('The database went away');

      const attempt = context.app
        .get<ITicketRepository>(TICKET_REPOSITORY)
        .runTicketChange(async (change) => {
          await change.saveHold(
            { providerId, shopId },
            {
              ticketId: ticket.id,
              kind: 'dispute',
              reason: REASON,
              openedAt: new Date(),
              action: {
                actionId: randomUUID(),
                kind: 'ticket.hold',
                fingerprint: 'test',
                membershipId: staff.membership.id,
                sessionId: staff.sessionId,
              },
            },
          );

          throw failure;
        });

      await expect(attempt).rejects.toBe(failure);
      await expect(stored(ticket)).resolves.toEqual(NONE);
    });

    it('refuses to mark a held ticket as collected', async () => {
      const { ticket } = await setUpHeld();

      await expect(
        context.prisma.ticket.update({
          where: { id: ticket.id },
          data: { collectedAt: new Date() },
        }),
      ).rejects.toThrow('ticket_collected_hold_check');
    });

    it('refuses to settle a lost ticket without a proof', async () => {
      const { shop, ticket, holdId } = await setUpHeld();

      await expect(
        context.prisma.hold.update({
          where: {
            shopId_actionId: { shopId: shop.shop.id, actionId: holdId },
          },
          data: { resolvedActionId: ticket.payment?.actionId, note: NOTE },
        }),
      ).rejects.toThrow('hold_resolution_check');
    });

    it('refuses a second open hold of the same kind', async () => {
      const { shop, ticket } = await setUpHeld();

      await expect(
        context.prisma.hold.create({
          data: {
            providerId: shop.shop.providerId,
            shopId: shop.shop.id,
            ticketId: ticket.id,
            actionId: ticket.payment?.actionId ?? '',
            kind: 'lost_ticket',
            reason: REASON,
          },
        }),
      ).rejects.toMatchObject({ code: 'P2002' });
    });
  });
});
