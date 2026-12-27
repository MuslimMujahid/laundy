import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { TrialShop } from '../scripts/trial-shop';
import type { TicketList } from '../src/database/interfaces';
import type { LineProgress } from '../src/generated/prisma/client';
import {
  CountTicketsService,
  ListTicketsService,
} from '../src/modules/tickets/services';
import { exampleOrder, useShopApp, type Staff } from './shop-fixtures';
import { insertTickets, type NewTicket } from './ticket-rows';
import { ticketSteps } from './ticket-steps';

type ListedTicket = {
  id: string;
  reference: string;
  customerName: string;
  customerPhone?: string | null;
  intakeAt: string;
  promisedAt: string;
  timeZone: string;
  status: LineProgress;
  readyAt: string | null;
  totalIdr: number;
  isPaid: boolean;
  isOverdue: boolean;
  unfinishedServices: string[];
};

type Page = {
  data: ListedTicket[];
  pagination: { offset: number; limit: number; total: number };
};

const LISTS: TicketList[] = ['unfinished', 'overdue', 'awaiting-collection'];
const PAST = '2026-01-05T14:00:00+07:00';

const references = ({ data }: Page) => data.map(({ reference }) => reference);

describe('Ticket lists and search (e2e)', () => {
  const context = useShopApp();
  const { signInStaff, createShop, signInAs, save } = context;
  const { openShop, setUp: prepareTicket, pay, collect } = ticketSteps(context);

  const addTickets = (shop: TrialShop, tickets: NewTicket[]) =>
    insertTickets(context.prisma, shop, tickets);

  async function getList(
    { browser, membership }: Staff,
    list: TicketList,
    page: { offset?: number; limit?: number } = {},
  ): Promise<Page> {
    const response = await browser
      .get('/tickets')
      .query({ list, membershipId: membership.id, ...page })
      .expect(200);

    return response.body as Page;
  }

  async function getCounts({ browser, membership }: Staff) {
    const response = await browser
      .get('/tickets/counts')
      .query({ membershipId: membership.id })
      .expect(200);

    return (response.body as { data: Record<TicketList, number> }).data;
  }

  async function search(
    { browser, membership }: Staff,
    query: string,
  ): Promise<Page> {
    const response = await browser
      .post('/tickets/search')
      .send({ membershipId: membership.id, query })
      .expect(200);

    return response.body as Page;
  }

  /** Changes a service the way the ticket page does. */
  async function change(
    { browser, membership }: Staff,
    reference: string,
    label: string,
    kind: 'start' | 'finish' | 'reopen',
  ) {
    const response = await browser
      .get(`/tickets/by-reference/${reference}`)
      .expect(200);

    const { data: ticket } = response.body as {
      data: {
        id: string;
        lines: { id: string; label: string; revision: number }[];
      };
    };

    const line = ticket.lines.find((each) => each.label === label);

    await browser
      .post(`/tickets/${ticket.id}/lines/${line?.id}/progress`)
      .send({
        actionId: randomUUID(),
        membershipId: membership.id,
        change: kind,
        expectedRevision: line?.revision,
        reason: 'Still damp',
      })
      .expect(200);
  }

  async function finish(staff: Staff, reference: string, label: string) {
    await change(staff, reference, label, 'start');
    await change(staff, reference, label, 'finish');
  }

  describe('lists', () => {
    it('sorts unfinished tickets by promise, with their unfinished services', async () => {
      const shop = await createShop();
      const staff = await signInStaff(shop, ['processing']);

      await addTickets(shop, [
        { reference: 'AT-16', promisedAt: '2099-12-28T16:00:00+07:00' },
        { reference: 'AT-14', promisedAt: '2099-12-28T14:00:00+07:00' },
        { reference: 'AT-15', promisedAt: '2099-12-28T15:00:00+07:00' },
      ]);

      await finish(staff, 'AT-15', 'Bed Cover');

      const page = await getList(staff, 'unfinished');

      expect(references(page)).toEqual(['AT-14', 'AT-15', 'AT-16']);
      expect(page.pagination).toEqual({ offset: 0, limit: 50, total: 3 });

      expect(
        page.data.map(({ unfinishedServices, status }) => [
          status,
          unfinishedServices,
        ]),
      ).toEqual([
        ['received', ['Bed Cover', 'Cuci Setrika']],
        ['in_progress', ['Cuci Setrika']],
        ['received', ['Bed Cover', 'Cuci Setrika']],
      ]);
    });

    it('counts a ticket as overdue once, and only after its promise', async () => {
      const shop = await createShop();

      await addTickets(shop, [{ promisedAt: '2026-01-05T14:00:00+07:00' }]);

      const scope = { providerId: shop.shop.providerId, shopId: shop.shop.id };

      const listAt = (list: TicketList, time: string) =>
        context.app
          .get(ListTicketsService)
          .list(
            scope,
            { list, limit: 50, offset: 0 },
            new Date(`2026-01-05T${time}+07:00`),
          );

      const onTime = await listAt('overdue', '14:00:00');

      expect(onTime.data).toEqual([]);
      expect(onTime.pagination.total).toBe(0);

      expect((await listAt('unfinished', '14:00:00')).data).toMatchObject([
        { isOverdue: false },
      ]);

      const late = await listAt('overdue', '14:01:00');

      expect(late.data).toMatchObject([{ reference: 'T-1', isOverdue: true }]);
      expect(late.pagination.total).toBe(1);

      expect((await listAt('unfinished', '14:01:00')).data).toMatchObject([
        { reference: 'T-1', isOverdue: true },
      ]);
    });

    it('moves a late ticket to awaiting collection and back when reopened', async () => {
      const shop = await createShop();
      const staff = await signInStaff(shop, ['processing']);

      await addTickets(shop, [{ promisedAt: PAST }]);
      await finish(staff, 'T-1', 'Bed Cover');
      expect(references(await getList(staff, 'overdue'))).toEqual(['T-1']);

      await finish(staff, 'T-1', 'Cuci Setrika');
      expect(references(await getList(staff, 'unfinished'))).toEqual([]);
      expect(references(await getList(staff, 'overdue'))).toEqual([]);

      const [ready] = (await getList(staff, 'awaiting-collection')).data;

      expect(ready).toMatchObject({
        reference: 'T-1',
        status: 'ready',
        isOverdue: false,
        unfinishedServices: [],
      });

      expect(ready?.readyAt).not.toBeNull();

      await change(staff, 'T-1', 'Bed Cover', 'reopen');

      expect(references(await getList(staff, 'awaiting-collection'))).toEqual(
        [],
      );

      for (const list of ['unfinished', 'overdue'] as const) {
        expect((await getList(staff, list)).data).toMatchObject([
          { reference: 'T-1', unfinishedServices: ['Bed Cover'] },
        ]);
      }
    });

    it('sorts tickets awaiting collection by ready time', async () => {
      const shop = await createShop();

      await addTickets(shop, [
        { reference: 'AT-12', readyAt: '2026-01-05T12:00:00+07:00' },
        { reference: 'AT-11', readyAt: '2026-01-05T11:00:00+07:00' },
      ]);

      const page = await getList(
        await signInStaff(shop),
        'awaiting-collection',
      );

      expect(references(page)).toEqual(['AT-11', 'AT-12']);
    });

    it('pages through equal times without repeating or missing a ticket', async () => {
      const shop = await createShop();
      const staff = await signInStaff(shop);

      await addTickets(
        shop,
        Array.from({ length: 51 }, () => ({ promisedAt: PAST })),
      );

      for (const list of ['unfinished', 'overdue'] as const) {
        const first = await getList(staff, list);
        const second = await getList(staff, list, { offset: 50 });

        expect(first.data).toHaveLength(50);
        expect(second.data).toHaveLength(1);
        expect(second.pagination).toEqual({ offset: 50, limit: 50, total: 51 });

        const ids = [...first.data, ...second.data].map(({ id }) => id);

        expect(new Set(ids).size).toBe(51);
        expect(ids).toEqual([...ids].sort());
      }
    });

    it("leaves out phone numbers, which the lists don't show", async () => {
      const shop = await createShop();

      await addTickets(shop, [{ customerPhone: '0812-3456-7890' }]);

      const [ticket] = (await getList(await signInStaff(shop), 'unfinished'))
        .data;

      expect(Object.keys(ticket ?? {}).sort()).toEqual([
        'cancelledAt',
        'collectedAt',
        'customerName',
        'deliverAt',
        'id',
        'intakeAt',
        'isLateForDelivery',
        'isOnHold',
        'isOverdue',
        'isPaid',
        'isUnchecked',
        'needsCall',
        'promisedAt',
        'readyAt',
        'reference',
        'status',
        'timeZone',
        'totalIdr',
        'unfinishedServices',
      ]);
    });

    it('shows the total of a ticket and whether it was paid', async () => {
      const { staff, ticket } = await prepareTicket({ isPaid: false });

      const find = async () => {
        const [listed] = (await getList(staff, 'awaiting-collection')).data;
        const [found] = (await search(staff, ticket.reference)).data;

        return [listed, found].map((shown) => [shown?.totalIdr, shown?.isPaid]);
      };

      expect(await find()).toEqual([
        [ticket.totalIdr, false],
        [ticket.totalIdr, false],
      ]);

      await pay(staff, ticket);

      expect(await find()).toEqual([
        [ticket.totalIdr, true],
        [ticket.totalIdr, true],
      ]);
    });

    it('counts what each list has, and nothing that was collected', async () => {
      const opened = await openShop();
      const { shop, staff } = opened;

      expect(await getCounts(staff)).toEqual({
        unfinished: 0,
        overdue: 0,
        'awaiting-collection': 0,
        deliveries: 0,
        unchecked: 0,
      });

      await addTickets(shop, [
        { promisedAt: PAST },
        { promisedAt: PAST },
        {},
        { promisedAt: PAST, readyAt: PAST },
      ]);

      const { ticket: collected } = await prepareTicket({}, opened);

      expect((await getCounts(staff))['awaiting-collection']).toBe(2);

      await collect(staff, collected).expect(200);

      const counts = await getCounts(staff);

      expect(counts).toEqual({
        unfinished: 3,
        overdue: 2,
        'awaiting-collection': 1,
        deliveries: 0,
        unchecked: 0,
      });

      for (const list of LISTS) {
        expect((await getList(staff, list)).pagination.total).toBe(
          counts[list],
        );
      }
    });

    it('counts a ticket as overdue only after its promise', async () => {
      const shop = await createShop();

      await addTickets(shop, [{ promisedAt: PAST }]);

      const countAt = (time: string) =>
        context.app
          .get(CountTicketsService)
          .count(
            { providerId: shop.shop.providerId, shopId: shop.shop.id },
            new Date(`2026-01-05T${time}+07:00`),
          );

      expect((await countAt('14:00:00')).overdue).toBe(0);
      expect((await countAt('14:01:00')).overdue).toBe(1);
    });

    it.each([
      {},
      { list: 'collected' },
      { list: 'overdue', limit: 0 },
      { list: 'overdue', limit: 51 },
      { list: 'overdue', limit: 'all' },
      { list: 'overdue', offset: -1 },
      { list: 'overdue', offset: 2_147_483_648 },
    ])('refuses %j', async (query) => {
      const { browser, membership } = await signInStaff(await createShop());

      const response = await browser
        .get('/tickets')
        .query({ membershipId: membership.id, ...query })
        .expect(400);

      expect(response.body).toMatchObject({ error: { code: 'BAD_REQUEST' } });
    });
  });

  describe('search', () => {
    /** One shop whose tickets differ in name, phone, reference and time. */
    async function setUp() {
      const shop = await createShop();

      await addTickets(shop, [
        {
          reference: 'W-0001',
          customerName: 'Ibu Sari',
          customerPhone: '0812-3456-7890',
          intakeAt: '2026-01-02T09:00:00+07:00',
        },
        {
          reference: 'W-0002',
          customerName: 'Ibu Sari',
          customerPhone: '+62 812 3456 1111',
          intakeAt: '2026-01-03T09:00:00+07:00',
          promisedAt: PAST,
        },
        {
          reference: 'W-0003',
          customerName: 'Diskon 50%',
          customerPhone: '0899 6278 000',
          intakeAt: '2026-01-04T09:00:00+07:00',
          readyAt: '2026-01-05T11:00:00+07:00',
        },
        {
          reference: 'W-0010',
          customerName: 'Budi_a\\b 500',
          customerPhone: '0812 3078 999',
          intakeAt: '2026-01-05T09:00:00+07:00',
        },
      ]);

      return signInStaff(shop);
    }

    it.each([
      ['part of a name in another case', 'sARi', ['W-0002', 'W-0001']],
      ['a reference in lowercase with spaces', ' w-0001 ', ['W-0001']],
      ['only part of a reference', 'W-00', []],
      ['part of a phone number', '3456 78', ['W-0001']],
      ['a number however it was typed', '0812 3456', ['W-0002', 'W-0001']],
      ['a country code', '+62 812 3456', ['W-0002', 'W-0001']],
      ['a 62 from inside a number', '6278', ['W-0003']],
      ['fewer than 4 digits, as a name', '500', ['W-0010']],
      ['a percent sign', '0%', ['W-0003']],
      ['an underscore', 'i_', ['W-0010']],
      ['a backslash', 'a\\', ['W-0010']],
      ['nothing that exists', 'Wati', []],
    ])('finds %s', async (_, query, expected) => {
      const page = await search(await setUp(), query);

      expect(references(page)).toEqual(expected);

      expect(page.pagination).toEqual({
        offset: 0,
        limit: 50,
        total: expected.length,
      });
    });

    it('shows what tells two namesakes apart, whatever their status', async () => {
      const staff = await setUp();

      expect((await search(staff, 'Ibu Sari')).data).toMatchObject([
        {
          reference: 'W-0002',
          customerPhone: '+62 812 3456 1111',
          intakeAt: '2026-01-03T02:00:00.000Z',
          promisedAt: '2026-01-05T07:00:00.000Z',
          isOverdue: true,
        },
        {
          reference: 'W-0001',
          customerPhone: '0812-3456-7890',
          intakeAt: '2026-01-02T02:00:00.000Z',
          promisedAt: '2099-12-28T07:00:00.000Z',
          isOverdue: false,
        },
      ]);

      expect((await search(staff, 'Diskon')).data).toMatchObject([
        { status: 'ready', isOverdue: false },
      ]);
    });

    it('returns the newest 50 of 51 matches with the total', async () => {
      const shop = await createShop();

      await addTickets(
        shop,
        Array.from({ length: 51 }, (_, minute) => ({
          customerName: `Sari ${minute}`,
          intakeAt: new Date(Date.UTC(2026, 0, 2, 2, minute)).toISOString(),
        })),
      );

      const page = await search(await signInStaff(shop), 'sari');

      expect(page.pagination.total).toBe(51);

      expect(page.data.map(({ customerName }) => customerName)).toEqual(
        Array.from({ length: 50 }, (_, index) => `Sari ${50 - index}`),
      );
    });

    it('finds a ticket saved at intake by its phone number', async () => {
      const shop = await createShop();
      const staff = await signInStaff(shop);

      const ticket = await save(staff, {
        ...exampleOrder(shop),
        customerPhone: '+62 812-3456-7890',
      });

      expect((await search(staff, '08123456')).data).toMatchObject([
        { reference: ticket.reference, customerPhone: '+62 812-3456-7890' },
      ]);
    });

    it.each(['s', '  s  ', '', 'x'.repeat(101), 'a\0b', 12, null, ['sari']])(
      'refuses %j',
      async (query) => {
        const { browser, membership } = await signInStaff(await createShop());

        const response = await browser
          .post('/tickets/search')
          .send({ membershipId: membership.id, query })
          .expect(400);

        expect(response.body).toMatchObject({ error: { code: 'BAD_REQUEST' } });
      },
    );
  });

  describe('access', () => {
    it.each([
      ['another provider', false],
      ['the same provider', true],
    ])('never returns tickets of a shop of %s', async (_, isSameProvider) => {
      const shopA = await createShop();

      await addTickets(shopA, [
        { reference: 'W-0001', customerPhone: '0812 3456', promisedAt: PAST },
        { reference: 'W-0002', readyAt: PAST },
      ]);

      const staffOfA = await signInStaff(shopA);

      const staffOfB = await signInStaff(
        await createShop(isSameProvider ? shopA.shop.providerId : undefined),
      );

      for (const list of LISTS) {
        expect((await getList(staffOfA, list)).pagination.total).toBe(1);

        expect(await getList(staffOfB, list)).toMatchObject({
          data: [],
          pagination: { total: 0 },
        });
      }

      expect(await getCounts(staffOfA)).toMatchObject({ unfinished: 1 });

      expect(await getCounts(staffOfB)).toMatchObject({
        unfinished: 0,
        overdue: 0,
        'awaiting-collection': 0,
      });

      for (const query of ['Sari', 'W-0001', '0812 3456']) {
        expect((await search(staffOfA, query)).data).not.toHaveLength(0);

        expect(await search(staffOfB, query)).toMatchObject({
          data: [],
          pagination: { total: 0 },
        });
      }
    });

    it('refuses a page that was opened by someone else', async () => {
      const shop = await createShop();

      await addTickets(shop, [{}]);

      const { browser } = await signInStaff(shop);
      const { membership: colleague } = await signInStaff(shop);
      const opened = { membershipId: colleague.id };

      const responses = [
        await browser.get('/tickets').query({ ...opened, list: 'unfinished' }),
        await browser.get('/tickets/counts').query(opened),
        await browser
          .post('/tickets/search')
          .send({ ...opened, query: 'Sari' }),
      ];

      for (const { status, body } of responses) {
        expect(status).toBe(409);
        expect(body).toMatchObject({ error: { code: 'SESSION_CHANGED' } });
      }
    });

    it('is only for people working at the shop', async () => {
      const shop = await createShop();

      const refused = [
        await signInStaff(shop, ['owner'], 'remote'),
        await signInStaff(shop, ['owner', 'counter'], 'remote'),
        await signInStaff(shop, ['counter'], 'password only elsewhere'),
        { ...(await signInAs('Nobody')), membership: { id: randomUUID() } },
      ];

      for (const { browser, membership } of refused) {
        const opened = { membershipId: membership.id };

        const list = await browser
          .get('/tickets')
          .query({ ...opened, list: 'unfinished' })
          .expect(403);

        const counts = await browser
          .get('/tickets/counts')
          .query(opened)
          .expect(403);

        const found = await browser
          .post('/tickets/search')
          .send({ ...opened, query: 'Sari' })
          .expect(403);

        expect(list.body).toMatchObject({ error: { code: 'FORBIDDEN' } });
        expect(counts.body).toMatchObject({ error: { code: 'FORBIDDEN' } });
        expect(found.body).toMatchObject({ error: { code: 'FORBIDDEN' } });
      }
    });

    it('needs a session that has not expired', async () => {
      const { browser, sessionId } = await signInStaff(await createShop());

      await context.prisma.session.update({
        where: { id: sessionId },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });

      const signedOut = request(context.app.getHttpServer());

      for (const client of [browser, signedOut]) {
        await client.get('/tickets?list=unfinished').expect(401);
        await client.get('/tickets/counts').expect(401);

        await client
          .post('/tickets/search')
          .send({ query: 'Sari' })
          .expect(401);
      }
    });
  });
});
