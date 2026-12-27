import { randomUUID } from 'node:crypto';
import type { PaymentMethod, StaffRole } from '../src/generated/prisma/client';
import {
  exampleOrder,
  useShopApp,
  type SignInPlace,
  type Staff,
} from './shop-fixtures';
import { newPhoto } from './photo-steps';
import { ticketSteps, type OpenedShop } from './ticket-steps';

type Total = { count: number; amountIdr: number };

type MethodTotal = Total & { method: PaymentMethod | null };

type DayBody = {
  takenAt: string;
  day: string;
  today: string;
  total: Total;
  methods: MethodTotal[];
  staff: (Total & {
    membershipId: string;
    staffName: string;
    methods: MethodTotal[];
    refundMethods: MethodTotal[];
  })[];
  refundTotal: Total;
  refundMethods: MethodTotal[];
  refunds: {
    actionId: string;
    reference: string;
    amountIdr: number;
    method: PaymentMethod;
    reason: string | null;
    membershipId: string;
    staffName: string;
    refundedAt: string;
  }[];
  payments: {
    actionId: string;
    reference: string;
    amountIdr: number;
    method: PaymentMethod | null;
    hasPhoto: boolean;
    missingPhotoReason: string | null;
    isFromCheck: boolean;
    membershipId: string;
    staffName: string;
    recordedAt: string;
  }[];
};

const PRICE = 54_000;

describe('Daily payments (e2e)', () => {
  const context = useShopApp();
  const { signInStaff, createShop, save } = context;
  const { openShop, pay } = ticketSteps(context);

  const ask = ({ browser, membership }: Staff, query: object = {}) =>
    browser
      .get('/payments/daily')
      .query({ membershipId: membership.id, ...query });

  async function openDay(owner: Staff, day?: string): Promise<DayBody> {
    const response = await ask(owner, day ? { day } : {}).expect(200);

    return (response.body as { data: DayBody }).data;
  }

  /** Records a payment, and moves it to another time if one is given. */
  async function payNew(
    { shop, staff }: OpenedShop,
    evidence: Parameters<typeof pay>[2],
    at?: string,
  ) {
    const ticket = await pay(
      staff,
      await save(staff, exampleOrder(shop)),
      evidence,
    );

    if (at) {
      await context.prisma.action.updateMany({
        where: { ticketId: ticket.id, kind: 'ticket.pay' },
        data: { createdAt: at },
      });
    }

    return ticket;
  }

  it('A8: adds up by method and by person', async () => {
    const opened = await openShop();
    const { shop } = opened;
    const colleague = { shop, staff: await signInStaff(shop) };
    const owner = await signInStaff(shop, ['owner'], 'remote');
    const photo = newPhoto().toString('base64');

    await payNew(opened, { method: 'cash' });
    await payNew(opened, { method: 'cash' });
    await payNew(opened, { method: 'qris', photo });
    const last = await payNew(colleague, { method: 'transfer', photo });

    await save(opened.staff, exampleOrder(shop));

    const { total, methods, staff, payments, day, today } =
      await openDay(owner);

    expect(day).toBe(today);
    expect(total).toEqual({ count: 4, amountIdr: 4 * PRICE });

    expect(methods).toEqual([
      { method: 'cash', count: 2, amountIdr: 2 * PRICE },
      { method: 'transfer', count: 1, amountIdr: PRICE },
      { method: 'qris', count: 1, amountIdr: PRICE },
    ]);

    // Both are called Staff, so only their IDs tell them apart.
    expect(staff).toHaveLength(2);

    expect(staff).toEqual(
      expect.arrayContaining([
        {
          membershipId: opened.staff.membership.id,
          staffName: 'Staff',
          count: 3,
          amountIdr: 3 * PRICE,
          methods: [
            { method: 'cash', count: 2, amountIdr: 2 * PRICE },
            { method: 'qris', count: 1, amountIdr: PRICE },
          ],
          refundMethods: [],
        },
        {
          membershipId: colleague.staff.membership.id,
          staffName: 'Staff',
          count: 1,
          amountIdr: PRICE,
          methods: [{ method: 'transfer', count: 1, amountIdr: PRICE }],
          refundMethods: [],
        },
      ]),
    );

    expect(payments).toHaveLength(4);

    // Exactly this, so no customer and no place in the storage.
    expect(payments[0]).toEqual({
      actionId: last.payment?.actionId,
      reference: last.reference,
      amountIdr: PRICE,
      method: 'transfer',
      hasPhoto: true,
      missingPhotoReason: null,
      isFromCheck: false,
      membershipId: colleague.staff.membership.id,
      staffName: 'Staff',
      recordedAt: last.payment?.recordedAt,
    });
  });

  it('020 A17: shows what was given back, by whom, how and why', async () => {
    const opened = await openShop();
    const { shop } = opened;
    const colleague = await signInStaff(shop);
    const kept = await payNew(opened, { method: 'cash' });

    const returned = await payNew(opened, {
      method: 'qris',
      missingPhotoReason: 'Camera is broken',
    });

    const response = await colleague.browser
      .post(`/tickets/${returned.id}/cancellation`)
      .send({
        actionId: randomUUID(),
        membershipId: colleague.membership.id,
        expectedRevision: 1,
        reason: 'Ibu Sari changed her mind',
        refundMethod: 'cash',
      })
      .expect(200);

    // Nothing went back for an order that wasn't paid.
    const unpaid = await save(opened.staff, exampleOrder(shop));

    await colleague.browser
      .post(`/tickets/${unpaid.id}/cancellation`)
      .send({
        actionId: randomUUID(),
        membershipId: colleague.membership.id,
        expectedRevision: 1,
        reason: 'Twice',
      })
      .expect(200);

    const { cancellation } = (response.body as { data: typeof returned }).data;
    const back = { method: 'cash', count: 1, amountIdr: PRICE };

    const refund = {
      actionId: cancellation?.actionId,
      reference: returned.reference,
      amountIdr: PRICE,
      method: 'cash',
      reason: 'Ibu Sari changed her mind',
      membershipId: colleague.membership.id,
      staffName: 'Staff',
      refundedAt: cancellation?.cancelledAt,
    };

    const atShop = await openDay(await signInStaff(shop, ['owner']));

    // The money did come in, so the payment stays.
    expect(atShop.total).toEqual({ count: 2, amountIdr: 2 * PRICE });

    expect(atShop.payments.map(({ reference }) => reference)).toEqual([
      returned.reference,
      kept.reference,
    ]);

    expect(atShop).toMatchObject({
      refundTotal: { count: 1, amountIdr: PRICE },
      refundMethods: [back],
    });

    expect(atShop.refunds).toEqual([refund]);

    expect(
      atShop.staff.map(({ membershipId, count, refundMethods }) => ({
        membershipId,
        count,
        refundMethods,
      })),
    ).toEqual(
      expect.arrayContaining([
        {
          membershipId: opened.staff.membership.id,
          count: 2,
          refundMethods: [],
        },
        {
          membershipId: colleague.membership.id,
          count: 0,
          refundMethods: [back],
        },
      ]),
    );

    // Whoever wrote the reason may have named the customer.
    const elsewhere = await openDay(
      await signInStaff(shop, ['owner'], 'remote'),
    );

    expect(elsewhere.refunds).toEqual([{ ...refund, reason: null }]);

    const { refunds } = await openDay(
      await signInStaff(await createShop(shop.shop.providerId), ['owner']),
    );

    expect(refunds).toEqual([]);
  });

  it('A9: begins and ends a day at midnight on the clock of the shop', async () => {
    for (const [timeZone, midnight] of [
      ['Asia/Jakarta', '2026-01-04T17:00:00.000Z'],
      ['Asia/Jayapura', '2026-01-04T15:00:00.000Z'],
    ] as const) {
      const opened = await openShop();

      await context.prisma.shop.update({
        where: { id: opened.shop.shop.id },
        data: { timeZone },
      });

      const owner = await signInStaff(opened.shop, ['owner']);
      const justBefore = new Date(Date.parse(midnight) - 1).toISOString();
      const nextMidnight = new Date(Date.parse(midnight) + 86_400_000);

      const before = await payNew(opened, { method: 'cash' }, justBefore);
      const after = await payNew(opened, { method: 'cash' }, midnight);

      await payNew(opened, { method: 'cash' }, nextMidnight.toISOString());

      const referencesOn = async (day: string) =>
        (await openDay(owner, day)).payments.map(({ reference }) => reference);

      await expect(referencesOn('2026-01-04')).resolves.toEqual([
        before.reference,
      ]);

      await expect(referencesOn('2026-01-05')).resolves.toEqual([
        after.reference,
      ]);
    }
  });

  it('shows a day without payments', async () => {
    const owner = await signInStaff(await createShop(), ['owner']);

    await expect(openDay(owner, '2099-12-31')).resolves.toMatchObject({
      day: '2099-12-31',
      total: { count: 0, amountIdr: 0 },
      methods: [],
      staff: [],
      payments: [],
      refundTotal: { count: 0, amountIdr: 0 },
      refundMethods: [],
      refunds: [],
    });
  });

  it.each(['yesterday', '2026-02-30', '2026-1-5', '2026-W01-1', '1999-12-31'])(
    'refuses %s as a day',
    async (day) => {
      const owner = await signInStaff(await createShop(), ['owner']);

      await ask(owner, { day }).expect(400);
    },
  );

  it('A10: is only for the owner', async () => {
    const opened = await openShop();
    const { shop } = opened;

    await payNew(opened, { method: 'cash' });

    for (const [roles, place, status] of [
      [['owner'], 'shop', 200],
      [['owner'], 'remote', 200],
      [['counter'], 'shop', 403],
      [['processing'], 'shop', 403],
      [['owner'], 'password only elsewhere', 403],
    ] satisfies [StaffRole[], SignInPlace, number][]) {
      const person = await signInStaff(shop, roles, place);

      expect([roles, place, (await ask(person)).status]).toEqual([
        roles,
        place,
        status,
      ]);
    }

    const neighbour = await signInStaff(
      await createShop(shop.shop.providerId),
      ['owner'],
    );

    await expect(openDay(neighbour)).resolves.toMatchObject({ payments: [] });

    const changed = await ask(neighbour, { membershipId: randomUUID() });

    expect(changed.status).toBe(409);
    expect(changed.body).toMatchObject({ error: { code: 'SESSION_CHANGED' } });

    await context.prisma.session.update({
      where: { id: neighbour.sessionId },
      data: { expiresAt: new Date('2020-01-01T00:00:00Z') },
    });

    await ask(neighbour).expect(401);
  });

  it('A11: tells the reason for a missing photo only at the shop', async () => {
    const opened = await openShop();

    await payNew(opened, {
      method: 'transfer',
      missingPhotoReason: 'Pak Budi showed it too quickly',
    });

    const missing = { method: 'transfer', hasPhoto: false };
    const atShop = await signInStaff(opened.shop, ['owner']);

    expect((await openDay(atShop)).payments).toMatchObject([
      { ...missing, missingPhotoReason: 'Pak Budi showed it too quickly' },
    ]);

    const elsewhere = await signInStaff(opened.shop, ['owner'], 'remote');
    const { payments } = await openDay(elsewhere);

    expect(payments).toMatchObject([{ ...missing, missingPhotoReason: null }]);
    expect(JSON.stringify(payments)).not.toContain('Budi');
  });
});
