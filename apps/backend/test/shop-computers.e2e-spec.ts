import { randomUUID } from 'node:crypto';
import { SetUpShopService } from '../src/modules/staff/services';
import { hashShopComputerKey } from '../src/shared/sessions';
import { codeFrom } from './authenticator';
import { sessionSteps } from './session-steps';
import { exampleOrder, useShopApp, type Staff } from './shop-fixtures';
import { staffSteps } from './staff-steps';

const ROUNDS = 20;
const COOKIE = /better-auth\.shop_computer=([\w-]{43});/;

describe('Shop computers (e2e)', () => {
  const context = useShopApp();
  const { createShop, openBrowser, signInStaff, save } = context;
  const steps = sessionSteps(context);
  const staff = staffSteps(context);

  const rowsOf = ({ membership }: Pick<Staff, 'membership'>) =>
    context.prisma.shopComputer.findMany({
      where: { shopId: membership.shopId },
    });

  const cookieIn = (response: {
    get(name: 'Set-Cookie'): string[] | undefined;
  }) => (response.get('Set-Cookie') ?? []).find((value) => COOKIE.test(value));

  const pay = (employee: Staff, ticket: { id: string; totalIdr: number }) =>
    employee.browser.post(`/tickets/${ticket.id}/payment`).send({
      actionId: randomUUID(),
      membershipId: employee.membership.id,
      amountIdr: ticket.totalIdr,
      method: 'cash',
    });

  it('puts whoever signs in on a registered browser at the shop', async () => {
    const shop = await createShop();
    const owner = await steps.signInWithApp(shop);
    const employee = await signInStaff(shop);
    const computer = await steps.register(owner, { name: '  Front   desk ' });

    expect(computer).toEqual({
      id: expect.any(String) as string,
      name: 'Front desk',
      registeredAt: expect.any(String) as string,
      registeredBy: 'Staff',
      removedAt: null,
      removedBy: null,
      isCurrent: false,
    });

    // The session that registered it stays elsewhere.
    const before = await owner.browser.get('/shop-session').expect(200);

    expect(before.body).toMatchObject({ data: { context: 'remote' } });

    // The employee uses the same browser, with only a password.
    const { browser } = owner;
    const email = await steps.emailOf(employee);

    await browser.post('/api/auth/sign-out').send({}).expect(200);
    await steps.enterPassword(browser, email).expect(200);

    const session = await browser.get('/shop-session').expect(200);

    expect(session.body).toMatchObject({
      data: {
        membershipId: employee.membership.id,
        context: 'shop',
        computerName: 'Front desk',
        idleMinutes: 30,
      },
    });

    await save({ ...employee, browser }, exampleOrder(shop));

    // And so does the owner, with their code.
    await steps.enterPassword(browser, owner.email).expect(200);
    await steps.enterCode(browser, codeFrom(owner.app.uri)).expect(200);

    await expect(steps.listComputers(owner)).resolves.toMatchObject([
      { id: computer.id, isCurrent: true },
      { isCurrent: false },
    ]);
  });

  it('keeps the key only in a cookie that scripts cannot read', async () => {
    const shop = await createShop();
    const owner = await steps.signInWithApp(shop);
    const response = await steps.sendComputer(owner).expect(201);
    const cookie = cookieIn(response) ?? '';
    const [, key = ''] = COOKIE.exec(cookie) ?? [];
    const rows = await rowsOf(owner);

    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain(`Max-Age=${400 * 24 * 60 * 60}`);
    expect(JSON.stringify(response.body)).not.toContain(key);
    expect(JSON.stringify(rows)).not.toContain(key);

    expect(rows).toMatchObject([
      {
        keyHash: hashShopComputerKey(key),
        registeredById: owner.membership.id,
        registeredSessionId: owner.sessionId,
      },
    ]);

    const list = await owner.browser.get('/shop-computers').expect(200);

    expect(JSON.stringify(list.body)).not.toContain(hashShopComputerKey(key));
  });

  it('counts the 400 days again whenever someone signs in', async () => {
    const shop = await createShop();
    const { membership } = await signInStaff(shop);
    const { browser, key } = await context.openShopBrowser(membership);
    const email = await steps.emailOf({ membership });
    const cookie = cookieIn(await steps.enterPassword(browser, email));

    expect(cookie).toContain(`better-auth.shop_computer=${key};`);
    expect(cookie).toContain(`Max-Age=${400 * 24 * 60 * 60}`);
  });

  it('registers once when the reply was lost, with a key that works', async () => {
    const shop = await createShop();
    const owner = await steps.signInWithApp(shop);
    const employee = await signInStaff(shop);
    const request = { actionId: randomUUID(), name: 'Counter' };
    const count = (await rowsOf(owner)).length;

    const lost = cookieIn(await steps.sendComputer(owner, request).expect(201));
    const repeat = await steps.sendComputer(owner, request).expect(201);

    expect(cookieIn(repeat)).toBeDefined();
    expect(cookieIn(repeat)).not.toBe(lost);
    await expect(rowsOf(owner)).resolves.toHaveLength(count + 1);

    const email = await steps.emailOf(employee);

    await steps.enterPassword(owner.browser, email).expect(200);
    await owner.browser.get('/shop-session').expect(200);

    const withLostKey = openBrowser().set('Cookie', lost?.split(';')[0] ?? '');

    await steps.enterPassword(withLostKey, email).expect(200);
    await withLostKey.get('/shop-session').expect(403);
  });

  it('refuses the same action ID for something else', async () => {
    const owner = await steps.signInWithApp(await createShop());
    const actionId = randomUUID();
    const computer = await steps.register(owner, { actionId });

    const other = await steps
      .sendComputer(owner, { actionId, name: 'Other' })
      .expect(409);

    expect(other.body).toMatchObject({
      error: { code: 'ACTION_CONTENT_MISMATCH' },
    });

    await steps.sendRemoval(owner, computer.id).expect(200);

    const late = await steps.sendComputer(owner, { actionId }).expect(409);

    expect(late.body).toMatchObject({ error: { code: 'CONFLICT' } });
    expect(cookieIn(late)).toBeUndefined();
  });

  it.each([
    ['no name', { name: '  ' }],
    ['a long name', { name: 'x'.repeat(61) }],
    ['a name that cannot be stored', { name: 'a\0b' }],
    ['no action ID', { actionId: undefined }],
  ])('refuses %s', async (_, more) => {
    const owner = await steps.signInWithApp(await createShop());

    await steps.sendComputer(owner, more).expect(400);
    await expect(rowsOf(owner)).resolves.toEqual([]);
  });

  describe('who may do this', () => {
    it('refuses everyone but an owner with a second factor', async () => {
      const shop = await createShop();
      const counter = await signInStaff(shop, ['counter', 'processing']);
      const passwordOwner = await signInStaff(shop, ['owner']);

      const elsewhere = await signInStaff(
        shop,
        ['owner'],
        'password only elsewhere',
      );

      const before = await rowsOf(counter);

      for (const person of [counter, passwordOwner, elsewhere]) {
        const response = await steps.sendComputer(person).expect(403);

        expect(cookieIn(response)).toBeUndefined();
      }

      for (const person of [counter, elsewhere]) {
        await person.browser.get('/shop-computers').expect(403);
        await steps.sendRemoval(person, before[0]?.id ?? '').expect(403);
      }

      await expect(rowsOf(counter)).resolves.toEqual(before);
    });

    it('has nothing to register at a registered computer', async () => {
      const shop = await createShop();
      const owner = await steps.signInWithApp(shop, ['owner'], 'shop');
      const before = await rowsOf(owner);

      await steps.sendComputer(owner).expect(409);
      await expect(rowsOf(owner)).resolves.toEqual(before);
    });

    it('refuses the page of someone who left', async () => {
      const shop = await createShop();
      const owner = await steps.signInWithApp(shop);
      const other = await signInStaff(shop, ['owner']);
      const computer = await steps.register(owner);
      const sender = { ...owner, membership: other.membership };

      for (const response of await Promise.all([
        steps.sendComputer(sender),
        steps.sendRemoval(sender, computer.id),
      ])) {
        expect(response.status).toBe(409);

        expect(response.body).toMatchObject({
          error: { code: 'SESSION_CHANGED' },
        });
      }
    });

    it.each(['the same provider', 'another provider'])(
      'shows and changes nothing of another shop of %s',
      async (provider) => {
        const shop = await createShop();

        const other = await createShop(
          provider === 'the same provider' ? shop.shop.providerId : undefined,
        );

        const owner = await steps.signInWithApp(shop);
        const stranger = await steps.signInWithApp(other);
        const computer = await steps.register(owner);

        await expect(steps.listComputers(stranger)).resolves.toEqual([]);
        await steps.sendRemoval(stranger, computer.id).expect(404);

        await expect(steps.listComputers(owner)).resolves.toMatchObject([
          { id: computer.id, removedAt: null },
        ]);
      },
    );
  });

  describe('removing one', () => {
    it('ends the access of everyone on it, for good', async () => {
      const shop = await createShop();
      const owner = await signInStaff(shop, ['owner']);
      const employee = await signInStaff(shop);
      const colleague = await signInStaff(shop);
      const email = await steps.emailOf(employee);

      const { shopComputerId } = await context.prisma.session.findUniqueOrThrow(
        { where: { id: employee.sessionId } },
      );

      const computerId = shopComputerId ?? '';

      await employee.browser.get('/shop-session').expect(200);

      const removed = await steps.sendRemoval(owner, computerId).expect(200);

      expect(removed.body).toMatchObject({
        data: {
          id: computerId,
          removedAt: expect.any(String) as string,
          removedBy: 'Staff',
          isCurrent: false,
        },
      });

      const refused = await employee.browser.get('/shop-session').expect(403);

      expect(refused.body).toMatchObject({
        error: { code: 'COMPUTER_NOT_REGISTERED' },
      });

      await employee.browser.post('/shop-session/activity').expect(403);
      await steps.enterPassword(employee.browser, email).expect(200);
      await employee.browser.get('/shop-session').expect(403);
      await colleague.browser.get('/shop-session').expect(200);

      // For an owner it is now like any other computer elsewhere.
      const elsewhere = await steps.signInWithApp(shop);

      await steps.enterPassword(employee.browser, elsewhere.email).expect(200);

      await steps
        .enterCode(employee.browser, codeFrom(elsewhere.app.uri))
        .expect(200);

      const remote = await employee.browser.get('/shop-session').expect(200);

      expect(remote.body).toMatchObject({ data: { context: 'remote' } });

      const again = await steps.sendRemoval(owner, computerId).expect(200);

      expect(again.body).toEqual(removed.body);

      await expect(
        context.prisma.shopComputer.findUnique({ where: { id: computerId } }),
      ).resolves.toMatchObject({
        removedById: owner.membership.id,
        removedSessionId: owner.sessionId,
      });
    });

    it('leaves an owner no remote access in the same session', async () => {
      const shop = await createShop();
      const owner = await steps.signInWithApp(shop, ['owner'], 'shop');

      const current = (await steps.listComputers(owner)).find(
        ({ isCurrent }) => isCurrent,
      );

      const response = await steps
        .sendRemoval(owner, current?.id ?? '')
        .expect(200);

      expect(response.body).toMatchObject({ data: { isCurrent: true } });
      await owner.browser.get('/shop-session').expect(403);
      await owner.browser.get('/staff').expect(403);
    });

    it('records no payment from it afterwards', async () => {
      const shop = await createShop();
      const owner = await signInStaff(shop, ['owner']);
      const colleague = await signInStaff(shop);
      const outcomes = new Set<number>();

      for (let round = 0; round < ROUNDS; round += 1) {
        const employee = await signInStaff(shop);
        const ticket = await save(colleague, exampleOrder(shop));

        const { shopComputerId } =
          await context.prisma.session.findUniqueOrThrow({
            where: { id: employee.sessionId },
          });

        const remove = () => steps.sendRemoval(owner, shopComputerId ?? '');

        // Each goes first in half of the rounds, so both outcomes are likely.
        const [paid] =
          round % 2 === 0
            ? await Promise.all([pay(employee, ticket), remove()])
            : (await Promise.all([remove(), pay(employee, ticket)])).reverse();

        const payment = await context.prisma.payment.findFirst({
          where: { ticketId: ticket.id },
        });

        outcomes.add(paid?.status ?? 0);
        expect([200, 403]).toContain(paid?.status);
        expect(payment !== null).toBe(paid?.status === 200);
        await pay(employee, ticket).expect(403);
      }

      expect(outcomes.size).toBe(2);
    });
  });

  it('lets the owner of a new shop start at its counter', async () => {
    const email = `${randomUUID()}@example.com`;

    const { token } = await context.app.get(SetUpShopService).create({
      providerName: `Provider ${randomUUID()}`,
      shop: { name: 'Shop', timeZone: 'Asia/Jakarta', operatingMode: 'web' },
      owner: { name: 'Rina', email },
    });

    await staff.choosePassword(token).expect(200);

    const browser = openBrowser();

    await steps.enterPassword(browser, email).expect(200);

    const app = await steps.setUp(browser);

    const membership = await context.prisma.membership.findFirstOrThrow({
      where: { user: { email } },
    });

    await steps.register({ browser, membership, sessionId: '' });
    await browser.post('/api/auth/sign-out').send({}).expect(200);
    await steps.enterPassword(browser, email).expect(200);
    await steps.enterCode(browser, codeFrom(app.uri)).expect(200);

    const session = await browser.get('/shop-session').expect(200);

    expect(session.body).toMatchObject({ data: { context: 'shop' } });
  });
});
