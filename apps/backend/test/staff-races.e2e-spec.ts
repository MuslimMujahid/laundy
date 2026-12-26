import { randomUUID } from 'node:crypto';
import { exampleOrder, useShopApp, type Staff } from './shop-fixtures';
import { staffSteps } from './staff-steps';

const ROUNDS = 20;

describe('Staff access at the same moment (e2e)', () => {
  const context = useShopApp();
  const { createShop, signInStaff, save } = context;
  const steps = staffSteps(context);

  const pay = (staff: Staff, ticket: { id: string; totalIdr: number }) =>
    staff.browser.post(`/tickets/${ticket.id}/payment`).send({
      actionId: randomUUID(),
      membershipId: staff.membership.id,
      amountIdr: ticket.totalIdr,
      method: 'cash',
    });

  it('leaves an owner when two take the role from each other', async () => {
    const shop = await createShop();

    const [first, second] = await Promise.all([
      signInStaff(shop, ['owner'], 'shop with a code'),
      signInStaff(shop, ['owner'], 'shop with a code'),
    ]);

    for (let round = 0; round < ROUNDS; round += 1) {
      const staff = await steps.list(first);

      const [ofFirst, ofSecond] = [first, second].map(({ membership }) =>
        staff.find(({ membershipId }) => membershipId === membership.id),
      );

      if (!ofFirst || !ofSecond) {
        throw new Error('An owner is missing from the list');
      }

      const responses = await Promise.all([
        steps.sendAccess(first, ofSecond, { roles: ['counter'] }),
        steps.sendAccess(second, ofFirst, { roles: ['counter'] }),
      ]);

      expect(responses.map(({ status }) => status).sort()).toEqual([200, 403]);

      const [winner, loser] =
        responses[0].status === 200 ? [first, second] : [second, first];

      await steps.setAccess(winner, loser.membership.id, { roles: ['owner'] });
    }
  });

  it('records no payment after its employee was deactivated', async () => {
    const shop = await createShop();

    const [owner, staff] = await Promise.all([
      signInStaff(shop, ['owner']),
      signInStaff(shop),
    ]);

    const employees = await Promise.all(
      Array.from({ length: ROUNDS }, () => signInStaff(shop)),
    );

    const outcomes = new Set<number>();

    for (const [round, employee] of employees.entries()) {
      const ticket = await save(staff, exampleOrder(shop));
      const member = await steps.find(owner, employee.membership.id);

      const deactivate = () =>
        steps.sendAccess(owner, member, { active: false });

      // Each goes first in half of the rounds, so both outcomes are likely.
      const [paid] =
        round % 2 === 0
          ? await Promise.all([pay(employee, ticket), deactivate()])
          : (
              await Promise.all([deactivate(), pay(employee, ticket)])
            ).reverse();

      outcomes.add(paid?.status ?? 0);

      const [change, payment] = await Promise.all([
        context.prisma.staffChange.findFirstOrThrow({
          where: { membershipId: employee.membership.id },
        }),
        context.prisma.action.findFirst({
          where: { ticketId: ticket.id, kind: 'ticket.pay' },
        }),
      ]);

      expect(change.active).toBe(false);
      expect([200, 401, 403]).toContain(paid?.status);
      expect(payment !== null).toBe(paid?.status === 200);
    }

    expect(outcomes.size).toBeGreaterThan(1);
  }, 60_000);

  describe('while a change waits for the shop', () => {
    async function waitForBlockedChange(blocked = 1) {
      for (let attempt = 0; attempt < 500; attempt += 1) {
        const [row] = await context.prisma.$queryRaw<{ count: bigint }[]>`
          SELECT count(*) FROM pg_stat_activity
          WHERE "application_name" = ${process.env.PGAPPNAME}
            AND "wait_event_type" = 'Lock'
        `;

        if (row && row.count >= blocked) {
          return;
        }

        await new Promise((resolve) => setTimeout(resolve, 10));
      }

      throw new Error('The change never waited for the shop');
    }

    /** Holds the shop, sends a request, then ends its sender's access. */
    async function endAccessDuring(
      staff: Staff,
      send: () => PromiseLike<{ status: number }>,
    ) {
      const { id, shopId } = staff.membership;

      const pending = await context.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`
          SELECT "id" FROM "shop" WHERE "id" = ${shopId}::uuid FOR UPDATE
        `;

        const response = Promise.resolve(send());

        await waitForBlockedChange();
        await tx.membership.update({ where: { id }, data: { active: false } });

        // Wrapped, because the request can only end after this transaction.
        return { response };
      });

      return pending.response;
    }

    it('ends a password link that is used meanwhile', async () => {
      const shop = await createShop();
      const owner = await signInStaff(shop, ['owner']);
      const staff = await signInStaff(shop);
      const member = await steps.find(owner, staff.membership.id);
      const { token } = await steps.createLink(owner, member.membershipId);

      // Both end the person's sessions, so both have to wait for this one.
      const { responses } = await context.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`
          SELECT "id" FROM "session" WHERE "id" = ${staff.sessionId} FOR UPDATE
        `;

        const change = Promise.resolve(
          steps.sendAccess(owner, member, { active: false }),
        );

        await waitForBlockedChange();

        const password = Promise.resolve(
          steps.choosePassword(token, 'a-new-password'),
        );

        await waitForBlockedChange(2);

        return { responses: Promise.all([change, password]) };
      });

      expect((await responses).map(({ status }) => status)).toEqual([200, 400]);
      await steps.signIn(member.email, 'a-new-password').expect(401);
    });

    it('refuses the payment of someone deactivated meanwhile', async () => {
      const shop = await createShop();
      const staff = await signInStaff(shop);
      const ticket = await save(staff, exampleOrder(shop));

      const { status } = await endAccessDuring(staff, () => pay(staff, ticket));

      expect(status).toBe(403);

      await expect(
        context.prisma.payment.count({ where: { ticketId: ticket.id } }),
      ).resolves.toBe(0);
    });

    it('refuses the order of someone deactivated meanwhile', async () => {
      const shop = await createShop();
      const staff = await signInStaff(shop);

      const { status } = await endAccessDuring(staff, () =>
        staff.browser.post('/tickets').send({
          ...exampleOrder(shop),
          membershipId: staff.membership.id,
        }),
      );

      expect(status).toBe(403);

      await expect(
        context.prisma.ticket.count({ where: { shopId: shop.shop.id } }),
      ).resolves.toBe(0);
    });

    it('013 A13: refuses the check of an owner deactivated meanwhile', async () => {
      const shop = await createShop();

      const [staff, owner] = await Promise.all([
        signInStaff(shop),
        signInStaff(shop, ['owner'], 'shop with a code'),
      ]);

      const { id } = await save(staff, exampleOrder(shop));

      // As after a recovery, which would be for every shop in this database.
      const { id: recoveryId } = await context.prisma.recovery.create({
        data: {
          providerId: owner.membership.providerId,
          shopId: owner.membership.shopId,
          recordsUntil: new Date(Date.now() - 60_000),
          startedAt: new Date(),
        },
      });

      await context.prisma.ticket.update({
        where: { id },
        data: { recoveryId },
      });

      const { status } = await endAccessDuring(owner, () =>
        owner.browser.post(`/tickets/${id}/check`).send({
          actionId: randomUUID(),
          membershipId: owner.membership.id,
          result: 'handed_over',
        }),
      );

      expect(status).toBe(403);

      await expect(
        context.prisma.ticket.findUniqueOrThrow({
          where: { id },
          include: { payment: true, checks: true },
        }),
      ).resolves.toMatchObject({ recoveryId, payment: null, checks: [] });
    });

    it('refuses the addition of an owner deactivated meanwhile', async () => {
      const shop = await createShop();
      const owner = await signInStaff(shop, ['owner']);
      const member = steps.newMember();

      const { status } = await endAccessDuring(owner, () =>
        steps.sendMember(owner, member),
      );

      expect(status).toBe(403);

      await expect(
        context.prisma.user.count({ where: { email: member.email } }),
      ).resolves.toBe(0);
    });
  });
});
