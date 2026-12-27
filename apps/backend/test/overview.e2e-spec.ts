import { randomUUID } from 'node:crypto';
import type { TicketList } from '../src/database/interfaces';
import { FindOverviewService } from '../src/modules/tickets/services';
import { exampleOrder, useShopApp, type Staff } from './shop-fixtures';
import { insertTickets } from './ticket-rows';
import { ticketSteps } from './ticket-steps';

type OverviewTicket = {
  reference: string;
  promisedAt: string;
  isOnHold: boolean;
  unfinishedServices: string[];
};

type OverviewList = { total: number; tickets: OverviewTicket[] };

type OverviewBody = {
  takenAt: string;
  overdue: OverviewList;
  notDue: OverviewList;
  awaitingCollection: OverviewList;
};

const PAST = '2026-01-05T14:00:00+07:00';

const referencesIn = ({ tickets }: OverviewList) =>
  tickets.map(({ reference }) => reference);

/** The references in each list. */
const referencesOf = (overview: OverviewBody) => ({
  overdue: referencesIn(overview.overdue),
  notDue: referencesIn(overview.notDue),
  awaitingCollection: referencesIn(overview.awaitingCollection),
});

describe('Owner overview (e2e)', () => {
  const context = useShopApp();
  const { openBrowser, signInStaff, createShop, save } = context;
  const { openShop, work, pay, collect } = ticketSteps(context);

  const sendFind = ({ browser, membership }: Staff) =>
    browser.get('/overview').query({ membershipId: membership.id });

  async function find(owner: Staff): Promise<OverviewBody> {
    const response = await sendFind(owner).expect(200);

    return (response.body as { data: OverviewBody }).data;
  }

  /** Intake refuses a promise in the past, so this moves a saved one there. */
  const makeLate = (id: string) =>
    context.prisma.ticket.update({
      where: { id },
      data: { intakeAt: '2026-01-02T09:00:00+07:00', promisedAt: PAST },
    });

  async function finishAll(staff: Staff, reference: string) {
    const response = await staff.browser
      .get(`/tickets/by-reference/${reference}`)
      .expect(200);

    let { data: ticket } = response.body as {
      data: Parameters<typeof work>[1];
    };

    for (const { label } of ticket.lines) {
      ticket = await work(staff, ticket, label, 'start');
      ticket = await work(staff, ticket, label, 'finish');
    }

    return ticket;
  }

  it('A1: shows each order in one list, and none that is over', async () => {
    const { shop, staff } = await openShop();
    const owner = await signInStaff(shop, ['owner'], 'remote');

    await insertTickets(context.prisma, shop, [
      { reference: 'LATE', promisedAt: PAST },
      { reference: 'HELD', promisedAt: '2026-01-05T15:00:00+07:00' },
      { reference: 'LATER' },
      { reference: 'READY', promisedAt: PAST, readyAt: PAST },
      { reference: 'CANCELLED', promisedAt: PAST },
    ]);

    const idOf = async (reference: string) => {
      const { id } = await context.prisma.ticket.findFirstOrThrow({
        where: { shopId: shop.shop.id, reference },
      });

      return id;
    };

    await staff.browser
      .post(`/tickets/${await idOf('HELD')}/holds`)
      .send({
        actionId: randomUUID(),
        membershipId: staff.membership.id,
        kind: 'dispute',
        reason: 'Says a shirt is missing',
      })
      .expect(200);

    const ownerAtShop = await signInStaff(shop, ['owner'], 'shop with a code');

    await ownerAtShop.browser
      .post(`/tickets/${await idOf('CANCELLED')}/cancellation`)
      .send({
        actionId: randomUUID(),
        membershipId: ownerAtShop.membership.id,
        expectedRevision: 1,
        reason: 'Changed their mind',
      })
      .expect(200);

    const collected = await save(staff, exampleOrder(shop));

    await finishAll(staff, collected.reference);
    await pay(staff, collected);
    await collect(staff, collected).expect(200);

    const overview = await find(owner);

    expect(referencesOf(overview)).toEqual({
      overdue: ['LATE', 'HELD'],
      notDue: ['LATER'],
      awaitingCollection: ['READY'],
    });

    expect(overview.overdue.tickets.map(({ isOnHold }) => isOnHold)).toEqual([
      false,
      true,
    ]);

    expect([
      overview.overdue.total,
      overview.notDue.total,
      overview.awaitingCollection.total,
    ]).toEqual([2, 1, 1]);
  });

  it('A2: counts an order as late once, only after its promise', async () => {
    const { shop, staff } = await openShop();
    const scope = { providerId: shop.shop.providerId, shopId: shop.shop.id };

    await insertTickets(context.prisma, shop, [
      { reference: 'DUE', promisedAt: PAST },
    ]);

    const at = (time: string) =>
      context.app.get(FindOverviewService).find(scope, new Date(time));

    const atPromise = await at('2026-01-05T14:00:00+07:00');

    expect(atPromise.takenAt).toEqual(new Date(PAST));
    expect(atPromise.overdue.tickets).toEqual([]);
    expect(atPromise.notDue.total).toBe(1);

    const after = await at('2026-01-05T14:01:00+07:00');

    expect(after.overdue.total).toBe(1);

    expect(after.overdue.tickets).toMatchObject([
      { reference: 'DUE', unfinishedServices: ['Bed Cover', 'Cuci Setrika'] },
    ]);

    expect(after.notDue.tickets).toEqual([]);

    await finishAll(staff, 'DUE');

    const finished = await at('2026-01-05T14:01:00+07:00');

    expect(finished.overdue.tickets).toEqual([]);
    expect(finished.notDue.tickets).toEqual([]);

    expect(finished.awaitingCollection.tickets).toMatchObject([
      { reference: 'DUE', unfinishedServices: [] },
    ]);
  });

  it('A3: sends no name, phone number, amount or ID', async () => {
    const shop = await createShop();
    const owner = await signInStaff(shop, ['owner'], 'remote');

    await insertTickets(
      context.prisma,
      shop,
      [
        { reference: 'LATE', promisedAt: PAST },
        { reference: 'LATER' },
        { reference: 'READY', readyAt: PAST },
      ].map((ticket) => ({
        ...ticket,
        customerName: 'Ibu Sari',
        customerPhone: '0812 3456 7890',
      })),
    );

    const { text } = await sendFind(owner).expect(200);

    const { data } = JSON.parse(text) as { data: OverviewBody };

    const fields = [data.overdue, data.notDue, data.awaitingCollection].map(
      ({ tickets }) => tickets.map((ticket) => Object.keys(ticket)),
    );

    const allowed = [
      'reference',
      'promisedAt',
      'timeZone',
      'readyAt',
      'deliverAt',
      'status',
      'isOnHold',
      'isUnchecked',
      'isLateForDelivery',
      'unfinishedServices',
    ];

    expect(fields).toEqual([[allowed], [allowed], [allowed]]);
    expect(text).not.toMatch(/Sari|0812|3456|32000/);

    const tickets = await context.prisma.ticket.findMany({
      where: { shopId: shop.shop.id },
    });

    for (const { id } of tickets) {
      expect(text).not.toContain(id);
    }
  });

  it('A4: is only for the owner of the shop', async () => {
    const shop = await createShop();
    const other = await createShop();

    await insertTickets(context.prisma, shop, [{ reference: 'OURS' }]);
    await insertTickets(context.prisma, other, [{ reference: 'THEIRS' }]);

    const [counter, processing, passwordOnly, theirOwner] = await Promise.all([
      signInStaff(shop, ['counter']),
      signInStaff(shop, ['processing']),
      signInStaff(shop, ['owner'], 'password only elsewhere'),
      signInStaff(other, ['owner'], 'remote'),
    ]);

    await sendFind(counter).expect(403);
    await sendFind(processing).expect(403);
    await sendFind(passwordOnly).expect(403);

    expect(referencesOf(await find(theirOwner))).toEqual({
      overdue: [],
      notDue: ['THEIRS'],
      awaitingCollection: [],
    });

    await openBrowser()
      .get('/overview')
      .query({ membershipId: theirOwner.membership.id })
      .expect(401);
  });

  it('A5: refuses a page that was opened by someone else', async () => {
    const shop = await createShop();

    const [before, now] = await Promise.all([
      signInStaff(shop, ['owner'], 'remote'),
      signInStaff(shop, ['owner'], 'remote'),
    ]);

    const { text } = await now.browser
      .get('/overview')
      .query({ membershipId: before.membership.id })
      .expect(409);

    expect(text).toContain('"SESSION_CHANGED"');
    expect(text).not.toContain('takenAt');
  });

  it('A6: agrees with the lists of the staff after every step', async () => {
    const { shop, staff } = await openShop();
    const owner = await signInStaff(shop, ['owner'], 'remote');
    const ownerAtShop = await signInStaff(shop, ['owner'], 'shop with a code');

    const staffList = async (list: TicketList) => {
      const response = await staff.browser
        .get('/tickets')
        .query({ list, membershipId: staff.membership.id })
        .expect(200);

      return (response.body as { data: { reference: string }[] }).data.map(
        ({ reference }) => reference,
      );
    };

    /** Compares both, and returns how many orders each list has. */
    const compare = async () => {
      const { overdue, notDue, awaitingCollection } = referencesOf(
        await find(owner),
      );

      expect(overdue).toEqual(await staffList('overdue'));

      expect([...overdue, ...notDue].sort()).toEqual(
        (await staffList('unfinished')).sort(),
      );

      expect(awaitingCollection.sort()).toEqual(
        (await staffList('awaiting-collection')).sort(),
      );

      return [overdue.length, notDue.length, awaitingCollection.length];
    };

    const first = await save(staff, exampleOrder(shop));
    const second = await save(staff, exampleOrder(shop));
    const third = await save(staff, exampleOrder(shop));

    expect(await compare()).toEqual([0, 3, 0]);

    await makeLate(first.id);
    await makeLate(second.id);

    expect(await compare()).toEqual([2, 1, 0]);

    await finishAll(staff, first.reference);

    expect(await compare()).toEqual([1, 1, 1]);

    await pay(staff, first);
    await collect(staff, first).expect(200);

    // The owner agrees on a later time for the second order.
    await ownerAtShop.browser
      .post(`/tickets/${second.id}/correction`)
      .send({
        actionId: randomUUID(),
        membershipId: ownerAtShop.membership.id,
        expectedRevision: second.revision,
        reason: 'Agreed on the phone',
        customerName: second.customerName,
        customerPhone: second.customerPhone,
        promisedAt: '2099-12-29T14:00:00+07:00',
        lines: second.lines.map(({ id, quantity }) => ({
          lineId: id,
          quantity,
        })),
      })
      .expect(200);

    expect(await compare()).toEqual([0, 2, 0]);

    await ownerAtShop.browser
      .post(`/tickets/${third.id}/cancellation`)
      .send({
        actionId: randomUUID(),
        membershipId: ownerAtShop.membership.id,
        expectedRevision: third.revision,
        reason: 'Changed their mind',
      })
      .expect(200);

    expect(await compare()).toEqual([0, 1, 0]);
  });

  it('A7: has an order in one list while it is being finished', async () => {
    const shop = await createShop();
    const owner = await signInStaff(shop, ['owner'], 'remote');
    const lists: string[] = [];
    let isReading = true;

    await insertTickets(context.prisma, shop, [
      { reference: 'BUSY', promisedAt: PAST },
    ]);

    /** Finishes and reopens the order, over and over. */
    const keepChanging = async () => {
      for (let turn = 0; isReading; turn++) {
        await context.prisma.ticket.updateMany({
          where: { shopId: shop.shop.id },
          data: { readyAt: turn % 2 === 0 ? PAST : null },
        });
      }
    };

    const keepReading = async () => {
      for (let turn = 0; turn < 60; turn++) {
        const found = Object.entries(referencesOf(await find(owner)))
          .filter(([, references]) => references.includes('BUSY'))
          .map(([list]) => list);

        lists.push(found.join(' and '));
      }
    };

    const changing = keepChanging();

    await Promise.all([keepReading(), keepReading(), keepReading()]).finally(
      () => {
        isReading = false;
      },
    );

    await changing;

    expect([...new Set(lists)].sort()).toEqual([
      'awaitingCollection',
      'overdue',
    ]);
  });

  it('A13: sends the 200 that are late longest, and how many there are', async () => {
    const shop = await createShop();
    const owner = await signInStaff(shop, ['owner'], 'remote');
    const first = new Date(PAST).getTime();

    await insertTickets(
      context.prisma,
      shop,
      Array.from({ length: 201 }, (_, index) => ({
        reference: `L-${index}`,
        promisedAt: new Date(first + index * 60_000).toISOString(),
      })),
    );

    const { overdue } = await find(owner);

    expect(overdue.total).toBe(201);
    expect(overdue.tickets).toHaveLength(200);

    expect(referencesIn(overdue)).toEqual(
      Array.from({ length: 200 }, (_, index) => `L-${index}`),
    );
  });
});
