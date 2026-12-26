import { SetUpShopService } from '../src/modules/staff/services';
import type { StaffRole } from '../src/generated/prisma/client';
import { codeFrom, wrongCodeFrom } from './authenticator';
import { sessionSteps } from './session-steps';
import {
  exampleOrder,
  useShopApp,
  type SignInPlace,
  type Staff,
} from './shop-fixtures';
import { staffSteps } from './staff-steps';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

describe('Two-step sign-in (e2e)', () => {
  const context = useShopApp();
  const { createShop, openBrowser, signInStaff, save } = context;
  const steps = sessionSteps(context);
  const staff = staffSteps(context);

  const statusOf = async ({ browser }: Pick<Staff, 'browser'>) => {
    const response = await browser.get('/second-factor').expect(200);

    return (response.body as { data: unknown }).data;
  };

  const storedFor = ({ membership }: Pick<Staff, 'membership'>) =>
    context.prisma.twoFactor.findUnique({
      where: { userId: membership.userId },
    });

  const sessionsOf = ({ membership }: Pick<Staff, 'membership'>) =>
    context.prisma.session.count({ where: { userId: membership.userId } });

  const historyOf = ({ membership }: Pick<Staff, 'membership'>) =>
    context.prisma.staffChange.findMany({
      where: { membershipId: membership.id, kind: 'second_factor_reset' },
    });

  describe('an owner elsewhere', () => {
    it('gets in with a code from the app that they set up', async () => {
      const shop = await createShop();

      const owner = await signInStaff(
        shop,
        ['owner'],
        'password only elsewhere',
      );

      const refused = await owner.browser.get('/shop-session').expect(403);

      expect(refused.body).toMatchObject({
        error: { code: 'SECOND_FACTOR_REQUIRED' },
      });

      await expect(statusOf(owner)).resolves.toEqual({
        isOn: false,
        setUp: 'allowed',
      });

      const app = await steps.setUp(owner.browser);

      expect(new URL(app.uri).searchParams.get('issuer')).toBe('Laundy');
      expect(new Set(app.recoveryCodes).size).toBe(10);
      await expect(statusOf(owner)).resolves.toMatchObject({ isOn: true });

      const now = await owner.browser.get('/shop-session').expect(200);

      expect(now.body).toMatchObject({
        data: {
          membershipId: owner.membership.id,
          context: 'remote',
          computerName: null,
          idleMinutes: null,
          secondFactor: true,
        },
      });
    });

    it('has no session between the password and the code', async () => {
      const owner = await steps.signInWithApp(await createShop());
      const browser = openBrowser();
      const before = await sessionsOf(owner);

      const answer = await steps
        .enterPassword(browser, owner.email)
        .expect(200);

      expect(answer.body).toMatchObject({ twoFactorRedirect: true });
      expect(answer.body).not.toHaveProperty('token');
      await browser.get('/shop-session').expect(401);
      await expect(sessionsOf(owner)).resolves.toBe(before);

      await steps.enterCode(browser, codeFrom(owner.app.uri)).expect(200);

      const session = await browser.get('/shop-session').expect(200);

      expect(session.body).toMatchObject({ data: { context: 'remote' } });
    });

    it('manages the shop but changes no tickets', async () => {
      const shop = await createShop();
      const owner = await steps.signInWithApp(shop, ['owner', 'counter']);
      const counter = await signInStaff(shop);
      const ticket = await save(counter, exampleOrder(shop));
      const { browser, membership } = owner;

      for (const path of ['/rates', '/staff', '/shop-computers']) {
        await browser.get(path).expect(200);
      }

      const membershipId = membership.id;
      const actionId = '00000000-0000-4000-8000-000000000001';

      for (const response of await Promise.all([
        browser.get('/tickets').query({ membershipId, list: 'unfinished' }),
        browser.get(`/tickets/by-reference/${ticket.reference}`),
        browser.post('/tickets').send({ membershipId, ...exampleOrder(shop) }),
        browser.post(`/tickets/${ticket.id}/payment`).send({
          membershipId,
          actionId,
          amountIdr: ticket.totalIdr,
          method: 'cash',
        }),
        browser
          .post(`/tickets/${ticket.id}/collection`)
          .send({ membershipId, actionId }),
      ])) {
        expect(response.status).toBe(403);
      }
    });

    it('loses access when they stop being an owner', async () => {
      const shop = await createShop();
      const owner = await steps.signInWithApp(shop);
      const other = await signInStaff(shop, ['owner']);

      await owner.browser.get('/staff').expect(200);

      await staff.setAccess(other, owner.membership.id, {
        roles: ['counter', 'processing'],
      });

      await owner.browser.get('/shop-session').expect(403);
      await owner.browser.get('/staff').expect(403);
      await owner.browser.get('/rates/current').expect(403);
    });
  });

  describe('wrong codes', () => {
    it('asks for the password again after five', async () => {
      const owner = await steps.signInWithApp(await createShop());
      const browser = openBrowser();
      const wrong = wrongCodeFrom(owner.app.uri);

      await steps.enterPassword(browser, owner.email).expect(200);

      for (let attempt = 0; attempt < 5; attempt += 1) {
        const response = await steps.enterCode(browser, wrong).expect(401);

        expect(response.body).toMatchObject({ code: 'INVALID_CODE' });
      }

      const right = codeFrom(owner.app.uri);
      const sixth = await steps.enterCode(browser, right).expect(400);

      expect(sixth.body).toMatchObject({
        code: 'TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE',
      });

      await steps.enterCode(browser, right).expect(401);
      await browser.get('/users/me').expect(401);

      await steps.enterPassword(browser, owner.email).expect(200);
      await steps.enterCode(browser, right).expect(200);
    });

    it('locks the account for 15 minutes after ten in a row', async () => {
      const owner = await steps.signInWithApp(await createShop());
      const browser = openBrowser();
      const wrong = wrongCodeFrom(owner.app.uri);

      for (let round = 0; round < 2; round += 1) {
        await steps.enterPassword(browser, owner.email).expect(200);

        for (let attempt = 0; attempt < 5; attempt += 1) {
          await steps.enterCode(browser, wrong).expect(401);
        }
      }

      const right = codeFrom(owner.app.uri);

      await steps.enterPassword(browser, owner.email).expect(200);

      const locked = await steps.enterCode(browser, right).expect(429);

      expect(locked.body).toMatchObject({ code: 'ACCOUNT_TEMPORARILY_LOCKED' });

      await steps
        .enterRecoveryCode(browser, owner.app.recoveryCodes[0] ?? '')
        .expect(429);

      const stored = await storedFor(owner);
      const lockedFor = (stored?.lockedUntil?.getTime() ?? 0) - Date.now();

      expect(lockedFor).toBeGreaterThan(FIFTEEN_MINUTES_MS - 60_000);
      expect(lockedFor).toBeLessThanOrEqual(FIFTEEN_MINUTES_MS);

      await context.prisma.twoFactor.update({
        where: { userId: owner.membership.userId },
        data: { lockedUntil: new Date(Date.now() - 1000) },
      });

      await steps.enterCode(browser, codeFrom(owner.app.uri)).expect(200);
    });

    it('needs the password of the same person first', async () => {
      const owner = await steps.signInWithApp(await createShop());

      await steps.enterCode(openBrowser(), codeFrom(owner.app.uri)).expect(401);
    });
  });

  it('accepts each recovery code once', async () => {
    const owner = await steps.signInWithApp(await createShop());
    const browser = openBrowser();
    const [first = '', second = ''] = owner.app.recoveryCodes;

    await steps.enterPassword(browser, owner.email).expect(200);
    await steps.enterRecoveryCode(browser, first).expect(200);

    const session = await browser.get('/shop-session').expect(200);

    expect(session.body).toMatchObject({
      data: { context: 'remote', secondFactor: true },
    });

    const again = openBrowser();

    await steps.enterPassword(again, owner.email).expect(200);
    await steps.enterRecoveryCode(again, first).expect(401);
    await again.get('/users/me').expect(401);
    await steps.enterRecoveryCode(again, second).expect(200);
  });

  it('lets no browser skip the code later', async () => {
    const owner = await steps.signInWithApp(await createShop());
    const browser = openBrowser();
    const code = codeFrom(owner.app.uri);

    await steps.enterPassword(browser, owner.email).expect(200);
    await steps.enterCode(browser, code, { trustDevice: true }).expect(400);
    await browser.get('/users/me').expect(401);
    await steps.enterCode(browser, code, { trustDevice: false }).expect(200);

    const next = await steps.enterPassword(browser, owner.email).expect(200);

    expect(next.body).toMatchObject({ twoFactorRedirect: true });
  });

  describe('setting it up', () => {
    async function ownerWithOldPassword(where: SignInPlace) {
      const shop = await createShop();
      const owner = await signInStaff(shop, ['owner'], where);

      await steps.passwordChosen(owner, 1.01);

      return owner;
    }

    it.each<[string, SignInPlace]>([
      ['elsewhere', 'password only elsewhere'],
      ['at the shop', 'shop'],
    ])('is refused with only an old password, %s', async (_, where) => {
      const owner = await ownerWithOldPassword(where);

      await expect(statusOf(owner)).resolves.toEqual({
        isOn: false,
        setUp: 'needs_link',
      });

      await steps.sendSetUp(owner.browser).expect(403);

      await owner.browser
        .post('/api/auth/two-factor/enable')
        .send({ password: 'correct-horse-battery' })
        .expect(404);

      await expect(storedFor(owner)).resolves.toBeNull();
    });

    it('works for a day after choosing a password with a link', async () => {
      const owner = await ownerWithOldPassword('password only elsewhere');
      const setUpShop = context.app.get(SetUpShopService);
      const email = await steps.emailOf(owner);

      const { token } = await setUpShop.createOwnerLink(email, {
        resetSecondFactor: false,
      });

      // The link itself changes nothing until it has been used.
      await steps.sendSetUp(owner.browser).expect(403);
      await staff.choosePassword(token).expect(200);

      const browser = openBrowser();

      await steps.enterPassword(browser, email).expect(200);
      await steps.passwordChosen(owner, 0.99);
      await steps.setUp(browser);
      await browser.get('/shop-session').expect(200);
    });

    it('takes a link from after becoming an owner', async () => {
      const shop = await createShop();
      const owner = await signInStaff(shop, ['owner'], 'remote');
      const member = await staff.add(owner);
      const { membershipId, email } = member;
      const before = await staff.createLink(owner, membershipId);

      await staff.choosePassword(before.token).expect(200);
      await staff.setAccess(owner, membershipId, { roles: ['owner'] });

      const browser = openBrowser();

      await steps.enterPassword(browser, email).expect(200);
      await steps.sendSetUp(browser).expect(403);

      const after = await staff.createLink(owner, membershipId);

      await staff.choosePassword(after.token).expect(200);
      await steps.enterPassword(browser, email).expect(200);
      await steps.setUp(browser);
    });

    it('works at the shop, and signing in there then takes a code', async () => {
      const owner = await signInStaff(await createShop(), ['owner']);
      const app = await steps.setUp(owner.browser);
      const session = await owner.browser.get('/shop-session').expect(200);

      expect(session.body).toMatchObject({
        data: { context: 'shop', secondFactor: true },
      });

      const next = await steps
        .enterPassword(owner.browser, await steps.emailOf(owner))
        .expect(200);

      expect(next.body).toMatchObject({ twoFactorRedirect: true });
      await steps.enterCode(owner.browser, codeFrom(app.uri)).expect(200);
    });

    it.each<[string, StaffRole[]]>([
      ['counter staff', ['counter']],
      ['combined staff', ['counter', 'processing']],
    ])('is refused to %s', async (_, roles) => {
      const employee = await signInStaff(await createShop(), roles);

      await expect(statusOf(employee)).resolves.toEqual({
        isOn: false,
        setUp: 'not_owner',
      });

      await steps.sendSetUp(employee.browser).expect(403);
      await expect(storedFor(employee)).resolves.toBeNull();
    });

    it('is refused to a former owner', async () => {
      const shop = await createShop();
      const former = await signInStaff(shop, ['owner'], 'remote');

      await context.prisma.membership.update({
        where: { id: former.membership.id },
        data: { active: false },
      });

      await steps.sendSetUp(former.browser).expect(403);
    });

    it('needs the password, and a right code to count', async () => {
      const owner = await signInStaff(await createShop(), ['owner']);
      const { browser } = owner;

      const refused = await steps.sendSetUp(browser, 'not-this').expect(400);

      expect(refused.body).toMatchObject({ error: { code: 'BAD_REQUEST' } });
      await steps.sendSetUp(browser, '').expect(400);
      await expect(storedFor(owner)).resolves.toBeNull();

      const abandoned = await steps.startSetUp(browser);

      const wrong = await steps
        .confirm(browser, wrongCodeFrom(abandoned.uri))
        .expect(400);

      expect(wrong.body).toMatchObject({ error: { code: 'WRONG_CODE' } });
      await steps.confirm(browser, 'abcdef').expect(400);

      await expect(statusOf(owner)).resolves.toMatchObject({ isOn: false });

      const plain = await steps
        .enterPassword(openBrowser(), await steps.emailOf(owner))
        .expect(200);

      expect(plain.body).not.toHaveProperty('twoFactorRedirect');

      const again = await steps.startSetUp(browser);

      await steps.confirm(browser, codeFrom(abandoned.uri)).expect(400);
      await steps.confirm(browser, codeFrom(again.uri)).expect(204);
      await expect(statusOf(owner)).resolves.toMatchObject({ isOn: true });
    });

    it('needs to be started before a code counts', async () => {
      const { browser } = await signInStaff(await createShop(), ['owner']);

      await steps.confirm(browser, '123456').expect(409);
    });

    it('can only be finished by someone who could start it', async () => {
      const owner = await signInStaff(await createShop(), ['owner']);
      const abandoned = await steps.startSetUp(owner.browser);
      const [recoveryCode = ''] = abandoned.recoveryCodes;

      const viaBetterAuth = async ({ browser }: Pick<Staff, 'browser'>) => {
        const code = codeFrom(abandoned.uri);

        await steps.enterCode(browser, code).expect(401);
        await steps.enterRecoveryCode(browser, recoveryCode).expect(401);
      };

      // Not even by the owner, because wrong codes aren't counted there.
      await viaBetterAuth(owner);
      await steps.passwordChosen(owner, 1.01);

      const browser = openBrowser();

      await steps
        .enterPassword(browser, await steps.emailOf(owner))
        .expect(200);

      await viaBetterAuth({ browser });
      await steps.confirm(browser, codeFrom(abandoned.uri)).expect(403);
      await browser.get('/shop-session').expect(403);
      await expect(statusOf(owner)).resolves.toMatchObject({ isOn: false });

      await expect(
        context.prisma.session.count({
          where: { userId: owner.membership.userId, secondFactor: true },
        }),
      ).resolves.toBe(0);
    });

    it('stops guesses of the password after five', async () => {
      const owner = await signInStaff(await createShop(), ['owner']);

      const guesses = await Promise.all(
        Array.from({ length: 8 }, () =>
          steps.sendSetUp(owner.browser, 'not-this'),
        ),
      );

      const statuses = guesses.map(({ status }) => status).sort();

      expect(statuses).toEqual([400, 400, 400, 400, 400, 429, 429, 429]);

      const refused = await steps.sendSetUp(owner.browser).expect(429);

      expect(refused.body).toMatchObject({
        error: { code: 'TOO_MANY_REQUEST' },
      });

      // The right one makes up for wrong ones before it.
      const other = await signInStaff(await createShop(), ['owner']);

      for (let round = 0; round < 2; round += 1) {
        for (let guess = 0; guess < 4; guess += 1) {
          await steps.sendSetUp(other.browser, 'not-this').expect(400);
        }

        await steps.sendSetUp(other.browser).expect(201);
      }

      // Only for this person.
      await steps.setUp(
        (await signInStaff(await createShop(), ['owner'])).browser,
      );
    });

    it('neither lengthens the session nor moves it to the shop', async () => {
      const owner = await steps.signInWithApp(await createShop());
      const { userId } = owner.membership;
      const signedInAt = new Date(Date.now() - 11 * 60 * 60 * 1000);

      await context.prisma.session.updateMany({
        where: { userId },
        data: { createdAt: signedInAt },
      });

      // The browser now has the key of a shop computer.
      await steps.register(owner);
      await steps.sendReset(owner, owner.membership.id).expect(200);
      await steps.setUp(owner.browser);

      const [session, ...others] = await context.prisma.session.findMany({
        where: { userId },
      });

      expect(others).toEqual([]);

      expect(session).toMatchObject({
        createdAt: signedInAt,
        expiresAt: new Date(signedInAt.getTime() + 12 * 60 * 60 * 1000),
        shopComputerId: null,
        secondFactor: true,
      });

      const now = await owner.browser.get('/shop-session').expect(200);

      expect(now.body).toMatchObject({ data: { context: 'remote' } });
    });

    it('is refused while it is on', async () => {
      const owner = await steps.signInWithApp(await createShop());
      const before = await storedFor(owner);

      await steps.sendSetUp(owner.browser).expect(409);
      await expect(storedFor(owner)).resolves.toEqual(before);
    });

    it('stores neither the secret nor the codes as text', async () => {
      const owner = await steps.signInWithApp(await createShop());
      const stored = JSON.stringify(await storedFor(owner));
      const shown = new URL(owner.app.uri).searchParams.get('secret') ?? '';

      expect(shown).toMatch(/^[A-Z2-7]{32,}$/);
      expect(stored).not.toContain(shown);

      for (const code of owner.app.recoveryCodes) {
        expect(stored).not.toContain(code);
      }

      const session = await owner.browser.get('/api/auth/get-session');

      expect(JSON.stringify(session.body)).not.toContain(shown);
    });
  });

  describe('a reset', () => {
    it('ends it for someone who lost their phone', async () => {
      const shop = await createShop();

      const [owner, other] = await Promise.all([
        steps.signInWithApp(shop),
        steps.signInWithApp(shop),
      ]);

      const response = await steps
        .sendReset(other, owner.membership.id)
        .expect(200);

      expect(response.body).toMatchObject({
        data: { membershipId: owner.membership.id, secondFactor: false },
      });

      await owner.browser.get('/users/me').expect(401);
      await expect(storedFor(owner)).resolves.toBeNull();

      await expect(historyOf(owner)).resolves.toMatchObject([
        {
          authorId: other.membership.id,
          sessionId: other.sessionId,
          roles: ['owner'],
          active: true,
        },
      ]);

      // The person themselves is now where someone without a phone is.
      await steps.passwordChosen(owner, 2);

      const browser = openBrowser();
      const next = await steps.enterPassword(browser, owner.email).expect(200);

      expect(next.body).not.toHaveProperty('twoFactorRedirect');
      await browser.get('/shop-session').expect(403);
      await steps.sendSetUp(browser).expect(403);
    });

    it('also ends a sign-in whose code was just checked', async () => {
      const owner = await steps.signInWithApp(await createShop());
      const { userId } = owner.membership;
      const browser = openBrowser();

      await steps.enterPassword(browser, owner.email).expect(200);

      let answer: Promise<unknown> = Promise.resolve();

      // The writes of a reset, which the sign-in has to wait for.
      await context.prisma.$transaction(
        async (tx) => {
          await tx.twoFactor.deleteMany({ where: { userId } });

          await tx.user.update({
            where: { id: userId },
            data: { twoFactorEnabled: false },
          });

          await tx.session.deleteMany({ where: { userId } });

          answer = steps
            .enterCode(browser, codeFrom(owner.app.uri))
            .then((response) => response);

          await waitForBlockedSignIn();
        },
        { timeout: 15_000 },
      );

      await answer;
      await browser.get('/users/me').expect(401);
      await expect(sessionsOf(owner)).resolves.toBe(0);
    });

    async function waitForBlockedSignIn() {
      for (let attempt = 0; attempt < 100; attempt += 1) {
        const [{ count } = { count: 0n }] = await context.prisma.$queryRaw<
          { count: bigint }[]
        >`
          SELECT count(*) FROM pg_stat_activity
          WHERE datname = current_database() AND wait_event_type = 'Lock'
            AND (query ILIKE '%two_factor%' OR query ILIKE '%FOR SHARE%')
        `;

        if (count > 0n) {
          return;
        }

        await new Promise((resolve) => setTimeout(resolve, 50));
      }

      throw new Error('The sign-in never waited for the reset');
    }

    it('lets an owner move to a new phone in the same session', async () => {
      const owner = await steps.signInWithApp(await createShop());
      const elsewhere = openBrowser();

      await steps.passwordChosen(owner, 2);
      await steps.enterPassword(elsewhere, owner.email).expect(200);
      await steps.enterCode(elsewhere, codeFrom(owner.app.uri)).expect(200);

      await steps.sendReset(owner, owner.membership.id).expect(200);
      await elsewhere.get('/users/me').expect(401);

      const next = await steps.setUp(owner.browser);

      expect(next.uri).not.toBe(owner.app.uri);
      await steps.enterPassword(elsewhere, owner.email).expect(200);
      await steps.enterCode(elsewhere, codeFrom(owner.app.uri)).expect(401);
      await steps.enterCode(elsewhere, codeFrom(next.uri)).expect(200);
    });

    it('counts once', async () => {
      const shop = await createShop();
      const owner = await steps.signInWithApp(shop);
      const other = await steps.signInWithApp(shop);
      const actionId = '6f8c1f0a-3f3e-4f53-9d0b-1f6f0a3c0001';

      const send = (id = owner.membership.id) =>
        steps.sendReset(other, id, { actionId });

      const responses = await Promise.all([send(), send()]);

      expect(responses.map(({ status }) => status)).toEqual([200, 200]);
      await expect(historyOf(owner)).resolves.toHaveLength(1);

      const reused = await send(other.membership.id).expect(409);

      expect(reused.body).toMatchObject({
        error: { code: 'ACTION_CONTENT_MISMATCH' },
      });

      const off = await steps.sendReset(other, owner.membership.id).expect(409);

      expect(off.body).toMatchObject({ error: { code: 'STAFF_CHANGED' } });
    });

    it('needs an owner of the shop with a second factor', async () => {
      const shop = await createShop();
      const owner = await steps.signInWithApp(shop);
      const passwordOnly = await signInStaff(shop, ['owner']);
      const employee = await signInStaff(shop);
      const stranger = await steps.signInWithApp(await createShop());

      const refused = await steps
        .sendReset(passwordOnly, owner.membership.id)
        .expect(403);

      expect(refused.body).toMatchObject({
        error: { code: 'SECOND_FACTOR_REQUIRED' },
      });

      await steps.sendReset(employee, owner.membership.id).expect(403);
      await steps.sendReset(stranger, owner.membership.id).expect(404);

      await steps
        .sendReset(owner, owner.membership.id, {
          membershipId: passwordOnly.membership.id,
        })
        .expect(409);

      await expect(storedFor(owner)).resolves.not.toBeNull();
      await expect(historyOf(owner)).resolves.toEqual([]);
    });

    it('is only part of an operator command when asked for', async () => {
      const owner = await steps.signInWithApp(await createShop());
      const setUpShop = context.app.get(SetUpShopService);

      await expect(
        setUpShop.createOwnerLink(owner.email, { resetSecondFactor: false }),
      ).resolves.toMatchObject({ needsSecondFactor: true });

      await expect(storedFor(owner)).resolves.not.toBeNull();

      const link = await setUpShop.createOwnerLink(owner.email, {
        resetSecondFactor: true,
      });

      expect(link.needsSecondFactor).toBe(false);
      await owner.browser.get('/users/me').expect(401);

      await expect(historyOf(owner)).resolves.toMatchObject([
        { authorId: null, sessionId: null, actionId: null },
      ]);

      await staff.choosePassword(link.token).expect(200);

      const browser = openBrowser();

      await steps.enterPassword(browser, owner.email).expect(200);
      await steps.setUp(browser);
    });

    it('shows in the list who uses two-step sign-in', async () => {
      const shop = await createShop();
      const owner = await steps.signInWithApp(shop);
      const other = await signInStaff(shop, ['owner']);

      await expect(
        staff.find(other, owner.membership.id),
      ).resolves.toMatchObject({ secondFactor: true });

      await expect(
        staff.find(other, other.membership.id),
      ).resolves.toMatchObject({ secondFactor: false });
    });
  });

  it.each([
    ['/two-factor/enable', { password: 'correct-horse-battery' }],
    ['/two-factor/disable', { password: 'correct-horse-battery' }],
    ['/two-factor/get-totp-uri', { password: 'correct-horse-battery' }],
    [
      '/two-factor/generate-backup-codes',
      { password: 'correct-horse-battery' },
    ],
    ['/two-factor/send-otp', {}],
    ['/two-factor/verify-otp', { code: '123456' }],
  ])("refuses Better Auth's own %s", async (path, body) => {
    const owner = await steps.signInWithApp(await createShop());
    const before = await storedFor(owner);

    await owner.browser.post(`/api/auth${path}`).send(body).expect(404);
    await expect(storedFor(owner)).resolves.toEqual(before);
    await expect(statusOf(owner)).resolves.toMatchObject({ isOn: true });
  });
});
