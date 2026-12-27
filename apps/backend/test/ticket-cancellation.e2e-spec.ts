import { randomUUID } from 'node:crypto';
import type { StaffRole } from '../src/generated/prisma/client';
import {
  exampleOrder,
  useShopApp,
  type SignInPlace,
  type Staff,
  type TicketBody,
} from './shop-fixtures';
import { ticketSteps } from './ticket-steps';

const PRICE = 54_000;

/** What spec 020 added. The rest is in `ticket-corrections.e2e-spec.ts`. */
describe('Cancelling without the owner (e2e)', () => {
  const context = useShopApp();
  const { signInStaff, createShop, save } = context;
  const { setUp, openShop, collect, reload } = ticketSteps(context);

  const send = (
    { browser, membership }: Staff,
    { id, revision }: TicketBody,
    changes: object = {},
  ) =>
    browser.post(`/tickets/${id}/cancellation`).send({
      actionId: randomUUID(),
      membershipId: membership.id,
      expectedRevision: revision,
      reason: 'Changed their mind',
      ...changes,
    });

  async function cancel(...request: Parameters<typeof send>) {
    const response = await send(...request).expect(200);

    return (response.body as { data: TicketBody }).data;
  }

  async function expectRefusal(
    request: ReturnType<typeof send>,
    status: number,
    code: string,
  ) {
    const response = await request;

    expect([response.status, response.body]).toMatchObject([
      status,
      { error: { code } },
    ]);
  }

  const REFUND = { refundMethod: 'cash' };

  it('A10: lets counter staff cancel an unpaid order', async () => {
    const { shop, ticket } = await setUp({ isPaid: false });
    const colleague = await signInStaff(shop);
    const cancelled = await cancel(colleague, ticket);

    expect(cancelled).toMatchObject({
      status: 'cancelled',
      cancellation: { reason: 'Changed their mind', refundMethod: null },
    });

    // Putting an order right still takes the owner.
    const other = await save(colleague, exampleOrder(shop));

    const correction = await colleague.browser
      .post(`/tickets/${other.id}/correction`)
      .send({
        actionId: randomUUID(),
        membershipId: colleague.membership.id,
        expectedRevision: 1,
        reason: 'Wrong name',
        customerName: 'Ibu Rina',
        promisedAt: other.promisedAt,
        lines: other.lines.map(({ id, quantity }) => ({
          lineId: id,
          quantity,
        })),
      });

    expect(correction.status).toBe(403);
  });

  it.each<StaffRole[]>([['counter'], ['owner']])(
    'A11: lets %s cancel a paid order once the money went back',
    async (...roles) => {
      const { shop, staff, ticket } = await setUp();
      const person = await signInStaff(shop, roles);
      const actionId = randomUUID();
      const cancelled = await cancel(person, ticket, { actionId, ...REFUND });

      expect(cancelled).toEqual({
        ...ticket,
        status: 'cancelled',
        cancellation: {
          actionId,
          reason: 'Changed their mind',
          refundMethod: 'cash',
          staffName: 'Staff',
          cancelledAt: expect.any(String) as string,
        },
      });

      // The laundry can't leave on this ticket any more.
      await expectRefusal(collect(staff, ticket), 409, 'CANCELLED');
      await expect(reload(staff, ticket)).resolves.toEqual(cancelled);
    },
  );

  it('A12: says that an order has been paid before it is cancelled', async () => {
    const { staff, ticket } = await setUp();

    await expectRefusal(send(staff, ticket), 409, 'ALREADY_PAID');
    await expect(reload(staff, ticket)).resolves.toEqual(ticket);
  });

  it('A13: gives nothing back that never came in', async () => {
    const { staff, ticket } = await setUp({ isPaid: false });

    await expectRefusal(send(staff, ticket, REFUND), 400, 'BAD_REQUEST');

    for (const refundMethod of ['qris', 'card', '', null, ['cash']]) {
      const paid = await setUp();
      const response = await send(paid.staff, paid.ticket, { refundMethod });

      // Null is the same as leaving it out.
      expect([refundMethod, response.status]).toEqual([
        refundMethod,
        refundMethod === null ? 409 : 400,
      ]);
    }

    await expect(reload(staff, ticket)).resolves.toEqual(ticket);
  });

  it('A14: leaves an order on hold to the owner', async () => {
    const { shop, staff, ticket } = await setUp();

    await staff.browser
      .post(`/tickets/${ticket.id}/holds`)
      .send({
        actionId: randomUUID(),
        membershipId: staff.membership.id,
        kind: 'lost_ticket',
        reason: 'No paper',
      })
      .expect(200);

    await expectRefusal(send(staff, ticket, REFUND), 409, 'ON_HOLD');

    const owner = await signInStaff(shop, ['owner']);

    await expect(cancel(owner, ticket, REFUND)).resolves.toMatchObject({
      status: 'cancelled',
    });
  });

  it('A14: lets counter staff cancel once the owner has settled the hold', async () => {
    const { shop, staff, ticket } = await setUp();
    const owner = await signInStaff(shop, ['owner']);
    const holdId = randomUUID();

    const post = ({ browser, membership }: Staff, path: string, body: object) =>
      browser
        .post(`/tickets/${ticket.id}/holds${path}`)
        .send({
          actionId: randomUUID(),
          membershipId: membership.id,
          ...body,
        })
        .expect(200);

    await post(staff, '', {
      actionId: holdId,
      kind: 'dispute',
      reason: 'A stain',
    });

    await post(owner, `/${holdId}/resolution`, { note: 'Money back' });

    await expect(cancel(staff, ticket, REFUND)).resolves.toMatchObject({
      status: 'cancelled',
    });
  });

  it('A15: gives the money back once, however often it is sent', async () => {
    const { shop, staff, ticket } = await setUp();
    const colleague = await signInStaff(shop);
    const request = { actionId: randomUUID(), ...REFUND };

    const [first, ...others] = await Promise.all(
      [1, 2, 3].map(() => cancel(staff, ticket, request)),
    );

    expect(others).toEqual([first, first]);

    for (const changed of [
      { ...request, refundMethod: 'transfer' },
      { ...request, refundMethod: undefined },
    ]) {
      await expectRefusal(
        send(staff, ticket, changed),
        409,
        'ACTION_CONTENT_MISMATCH',
      );
    }

    await expectRefusal(send(colleague, ticket, REFUND), 409, 'CANCELLED');

    await expect(
      context.prisma.cancellation.count({ where: { ticketId: ticket.id } }),
    ).resolves.toBe(1);
  });

  it('A16: never cancels what is handed over at the same moment', async () => {
    const opened = await openShop();
    const winners = new Set<string>();

    for (let round = 0; round < 16; round += 1) {
      const { staff, ticket } = await setUp({}, opened);

      const requests = [
        () => collect(staff, ticket),
        () => send(staff, ticket, REFUND),
      ];

      await Promise.all(
        (round % 2 ? requests.reverse() : requests).map((ask) => ask()),
      );

      const { status, collection, cancellation } = await reload(staff, ticket);

      winners.add(status);
      expect(collection === null).toBe(cancellation !== null);
    }

    expect(winners).toEqual(new Set(['collected', 'cancelled']));
  }, 60_000);

  it('A16: refuses an order that was collected', async () => {
    const { staff, ticket } = await setUp();

    await collect(staff, ticket).expect(200);
    await expectRefusal(send(staff, ticket, REFUND), 409, 'ALREADY_COLLECTED');
  });

  it('gives back what was paid at intake', async () => {
    const { shop, staff } = await openShop();

    const ticket = await save(staff, {
      ...exampleOrder(shop),
      payment: { amountIdr: PRICE, method: 'cash' },
    });

    await expect(
      cancel(staff, ticket, { refundMethod: 'transfer' }),
    ).resolves.toMatchObject({
      payment: { amountIdr: PRICE, method: 'cash' },
      cancellation: { refundMethod: 'transfer' },
    });
  });

  it('is refused to everyone else', async () => {
    const { shop, staff, ticket } = await setUp();

    for (const [roles, place, status, code] of [
      [['processing'], 'shop', 403, 'FORBIDDEN'],
      [['owner', 'counter'], 'remote', 403, 'FORBIDDEN'],
      [['counter'], 'password only elsewhere', 403, 'FORBIDDEN'],
    ] satisfies [StaffRole[], SignInPlace, number, string][]) {
      const person = await signInStaff(shop, roles, place);

      await expectRefusal(send(person, ticket, REFUND), status, code);
    }

    const neighbour = await signInStaff(await createShop(shop.shop.providerId));

    await expectRefusal(send(neighbour, ticket, REFUND), 404, 'NOT_FOUND');

    await context.prisma.membership.update({
      where: { id: staff.membership.id },
      data: { active: false },
    });

    await expectRefusal(send(staff, ticket, REFUND), 403, 'FORBIDDEN');

    await expect(
      context.prisma.cancellation.count({ where: { ticketId: ticket.id } }),
    ).resolves.toBe(0);
  });

  it('refuses a ticket that came back from a backup', async () => {
    const { shop, staff, ticket } = await setUp({ isPaid: false });
    const { providerId, id: shopId } = shop.shop;

    const recovery = await context.prisma.recovery.create({
      data: {
        providerId,
        shopId,
        recordsUntil: new Date(Date.now() - 1000),
        startedAt: new Date(),
      },
    });

    await context.prisma.ticket.update({
      where: { id: ticket.id },
      data: { recoveryId: recovery.id },
    });

    await expectRefusal(send(staff, ticket), 409, 'NOT_CHECKED');
  });
});
