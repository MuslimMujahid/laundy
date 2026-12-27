import { addMember } from '../scripts/trial-shop';
import { sessionSteps } from './session-steps';
import { useShopApp, type Staff } from './shop-fixtures';

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

describe('Sessions (e2e)', () => {
  const context = useShopApp();

  const {
    createShop,
    openBrowser,
    openShopBrowser,
    signInAs,
    signInOn,
    signInStaff,
  } = context;

  const steps = sessionSteps(context);

  const sessionOf = ({ sessionId }: Staff) =>
    context.prisma.session.findUniqueOrThrow({ where: { id: sessionId } });

  /** As if everything so far had happened this much earlier. */
  async function passTime(staff: Staff, ms: number) {
    const { createdAt, expiresAt } = await sessionOf(staff);

    await context.prisma.session.update({
      where: { id: staff.sessionId },
      data: {
        createdAt: new Date(createdAt.getTime() - ms),
        expiresAt: new Date(expiresAt.getTime() - ms),
      },
    });
  }

  const endsIn = async (staff: Staff) =>
    (await sessionOf(staff)).expiresAt.getTime() - Date.now();

  const useComputer = ({ browser }: Staff) =>
    browser.post('/shop-session/activity');

  describe('where someone signed in', () => {
    it.each([
      ['a browser that nobody registered', undefined],
      ['a browser with a made-up key', 'made-up'],
      ['a browser with an empty key', ''],
    ])('gives staff no access on %s', async (_, key) => {
      const shop = await createShop();
      const { membership } = await signInStaff(shop);
      const browser = openBrowser();

      if (key !== undefined) {
        browser.set('Cookie', `better-auth.shop_computer=${key}`);
      }

      await steps
        .enterPassword(browser, await steps.emailOf({ membership }))
        .expect(200);

      const refused = await browser.get('/shop-session').expect(403);

      expect(refused.body).toMatchObject({
        error: { code: 'COMPUTER_NOT_REGISTERED' },
      });

      for (const path of [
        '/rates/current',
        `/tickets?list=unfinished&membershipId=${membership.id}`,
        '/staff',
        '/shop-computers',
      ]) {
        const response = await browser.get(path).expect(403);

        expect(response.body).toMatchObject({ error: { code: 'FORBIDDEN' } });
      }

      await browser.post('/shop-session/activity').expect(403);
    });

    it('counts, not where the request comes from', async () => {
      const shop = await createShop();
      const { membership } = await signInStaff(shop);
      const email = await steps.emailOf({ membership });
      const elsewhere = openBrowser();
      const { browser: registered } = await openShopBrowser(membership);

      const answer = await steps.enterPassword(elsewhere, email).expect(200);
      const cookie = answer.get('Set-Cookie') ?? [];

      await registered.get('/shop-session').set('Cookie', cookie).expect(403);
    });

    it('says when someone works nowhere', async () => {
      const { browser } = await context.signInAs('Ada');
      const refused = await browser.get('/shop-session').expect(403);

      expect(refused.body).toMatchObject({ error: { code: 'NOT_A_MEMBER' } });
    });

    it('opens the shop of the computer to someone who works at two', async () => {
      const shops = await Promise.all([createShop(), createShop()]);
      const { userId, email } = await signInAs('Dewi');

      for (const shop of shops) {
        await addMember(context.prisma, shop, userId, ['counter']);
      }

      for (const shop of shops) {
        const { membership } = await signInStaff(shop, ['owner']);
        const { browser } = await openShopBrowser(membership);

        await signInOn(browser, email);

        const session = await browser.get('/shop-session').expect(200);

        expect(session.body).toMatchObject({
          data: { shop: { id: shop.shop.id }, context: 'shop' },
        });
      }
    });

    it.each(['the same provider', 'another provider'])(
      'gives no access on the computer of a shop of %s',
      async (provider) => {
        const shop = await createShop();

        const other = await createShop(
          provider === 'the same provider' ? shop.shop.providerId : undefined,
        );

        const { membership } = await signInStaff(shop);
        const stranger = await signInStaff(other);
        const owner = await steps.signInWithApp(other);
        const { browser } = await openShopBrowser(membership);

        await steps
          .enterPassword(browser, await steps.emailOf(stranger))
          .expect(200);

        await browser.get('/shop-session').expect(403);
        await browser.get('/rates/current').expect(403);

        // An owner of the other shop is elsewhere, so not at this shop.
        await steps.enterPassword(browser, owner.email).expect(200);

        await steps
          .enterRecoveryCode(browser, owner.app.recoveryCodes[0] ?? '')
          .expect(200);

        const session = await browser.get('/shop-session').expect(200);

        expect(session.body).toMatchObject({
          data: { shop: { id: other.shop.id }, context: 'remote' },
        });
      },
    );

    it('is never something that the browser can claim', async () => {
      const shop = await createShop();
      const { membership } = await signInStaff(shop);
      const { computerId } = await openShopBrowser(membership);
      const browser = openBrowser();

      const answer = await steps.enterPassword(
        browser,
        await steps.emailOf({ membership }),
        { shopComputerId: computerId, secondFactor: true },
      );

      if (answer.status === 200) {
        await browser.get('/shop-session').expect(403);
      }

      await expect(
        context.prisma.session.count({
          where: { shopComputerId: computerId },
        }),
      ).resolves.toBe(0);
    });
  });

  describe('at the shop', () => {
    it('ends after 30 minutes without input, though lists refresh', async () => {
      const staff = await signInStaff(await createShop());

      expect(await endsIn(staff)).toBeGreaterThan(29 * MINUTE_MS);
      expect(await endsIn(staff)).toBeLessThanOrEqual(30 * MINUTE_MS);

      // Four times 7 minutes.
      for (let request = 0; request < 4; request += 1) {
        await passTime(staff, 7 * MINUTE_MS);
        await staff.browser.get('/rates/current').expect(200);
        await staff.browser.get('/shop-session').expect(200);
        await staff.browser.get('/api/auth/get-session').expect(200);
      }

      await passTime(staff, 3 * MINUTE_MS);
      await staff.browser.get('/rates/current').expect(401);
      await useComputer(staff).expect(401);
    });

    it('goes on while someone uses the computer, for 12 hours', async () => {
      const staff = await signInStaff(await createShop());

      for (let half = 0; half < 23; half += 1) {
        await passTime(staff, 29.9 * MINUTE_MS);
        await useComputer(staff).expect(204);
      }

      // 11 hours and 28 minutes after signing in.
      expect(await endsIn(staff)).toBeGreaterThan(29 * MINUTE_MS);
      await passTime(staff, 20 * MINUTE_MS);
      await useComputer(staff).expect(204);
      expect(await endsIn(staff)).toBeLessThan(13 * MINUTE_MS);
      await passTime(staff, 13 * MINUTE_MS);
      await staff.browser.get('/shop-session').expect(401);
    });

    it('keeps its cookie no longer than that', async () => {
      const { membership } = await signInStaff(await createShop());
      const { browser } = await openShopBrowser(membership);
      const email = await steps.emailOf({ membership });
      const answer = await steps.enterPassword(browser, email).expect(200);

      const cookie = (answer.get('Set-Cookie') ?? []).find((value) =>
        value.includes('session_token='),
      );

      expect(cookie).toContain('Max-Age=43200;');
      expect(cookie).toContain('HttpOnly');
    });
  });

  describe('elsewhere', () => {
    it('lasts 12 hours, used or not', async () => {
      const owner = await steps.signInWithApp(await createShop());

      await passTime(owner, 11.9 * HOUR_MS);
      await owner.browser.get('/shop-session').expect(200);
      await useComputer(owner).expect(403);
      await passTime(owner, 0.2 * HOUR_MS);
      await owner.browser.get('/shop-session').expect(401);
    });

    it('lasts 30 minutes with only a password', async () => {
      const shop = await createShop();

      const owner = await signInStaff(
        shop,
        ['owner'],
        'password only elsewhere',
      );

      expect(await endsIn(owner)).toBeLessThanOrEqual(30 * MINUTE_MS);
    });
  });

  describe('the language of someone', () => {
    const choose = (
      { browser, membership }: Pick<Staff, 'browser' | 'membership'>,
      language: unknown,
    ) =>
      browser
        .put('/shop-session/language')
        .send({ membershipId: membership.id, language });

    const languageOf = async ({ browser }: Pick<Staff, 'browser'>) => {
      const answer = await browser.get('/shop-session').expect(200);

      return (answer.body as { data: { language: string | null } }).data
        .language;
    };

    it.each(['counter', 'processing', 'owner'] as const)(
      'is theirs on every computer when they work as %s',
      async (role) => {
        const shop = await createShop();
        const staff = await signInStaff(shop, [role]);
        const colleague = await signInStaff(shop, [role]);

        await expect(languageOf(staff)).resolves.toBeNull();
        await choose(staff, 'id').expect(204);
        await choose(staff, 'id').expect(204);

        const { browser } = await openShopBrowser(staff.membership);

        await signInOn(browser, await steps.emailOf(staff));

        await expect(languageOf(staff)).resolves.toBe('id');
        await expect(languageOf({ browser })).resolves.toBe('id');
        await expect(languageOf(colleague)).resolves.toBeNull();

        await choose(staff, 'en').expect(204);
        await expect(languageOf({ browser })).resolves.toBe('en');
      },
    );

    it('can be chosen by an owner who is elsewhere', async () => {
      const owner = await steps.signInWithApp(await createShop());

      await choose(owner, 'id').expect(204);
      await expect(languageOf(owner)).resolves.toBe('id');
    });

    it('is never changed from the page of someone else', async () => {
      const shop = await createShop();
      const staff = await signInStaff(shop);
      const owner = await signInStaff(shop, ['owner']);
      const stranger = await signInStaff(await createShop(), ['owner']);

      for (const { browser } of [owner, stranger]) {
        const refused = await choose(
          { browser, membership: staff.membership },
          'id',
        ).expect(409);

        expect(refused.body).toMatchObject({
          error: { code: 'SESSION_CHANGED' },
        });
      }

      for (const person of [staff, owner, stranger]) {
        await expect(languageOf(person)).resolves.toBeNull();
      }
    });

    it('needs someone who is signed in and still works there', async () => {
      const staff = await signInStaff(await createShop());

      await choose(
        { browser: openBrowser(), membership: staff.membership },
        'id',
      ).expect(401);

      await context.prisma.membership.update({
        where: { id: staff.membership.id },
        data: { active: false },
      });

      await choose(staff, 'id').expect(403);

      await expect(
        context.prisma.membership.findUniqueOrThrow({
          where: { id: staff.membership.id },
        }),
      ).resolves.toMatchObject({ language: null });
    });

    it.each(['fr', 'ID', '', null, undefined, ['id']])(
      'is never %j',
      async (language) => {
        const staff = await signInStaff(await createShop());

        await choose(staff, language).expect(400);
        await expect(languageOf(staff)).resolves.toBeNull();
      },
    );
  });
});
