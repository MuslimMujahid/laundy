import { useShopApp, type Staff } from './shop-fixtures';

describe('The language of a shop (e2e)', () => {
  const context = useShopApp();
  const { createShop, openBrowser, signInStaff } = context;

  const choose = (
    { browser, membership }: Pick<Staff, 'browser' | 'membership'>,
    language: unknown,
  ) =>
    browser
      .put('/shop-language')
      .send({ membershipId: membership.id, language });

  const languageOf = async ({ browser }: Pick<Staff, 'browser'>) => {
    const answer = await browser.get('/shop-session').expect(200);

    return (answer.body as { data: { shop: { language: string } } }).data.shop
      .language;
  };

  it('028 A4: is Indonesian until an owner decides otherwise', async () => {
    const shop = await createShop();

    await expect(languageOf(await signInStaff(shop))).resolves.toBe('id');
  });

  it.each(['shop', 'remote'] as const)(
    '028 A1: is the same for everyone in the shop, once an owner chose it (%s)',
    async (where) => {
      const shop = await createShop();
      const owner = await signInStaff(shop, ['owner'], where);
      const counter = await signInStaff(shop, ['counter']);
      const processing = await signInStaff(shop, ['processing']);

      const neighbour = await signInStaff(
        await createShop(shop.shop.providerId),
      );

      await choose(owner, 'en').expect(204);
      await choose(owner, 'en').expect(204);

      for (const person of [owner, counter, processing]) {
        await expect(languageOf(person)).resolves.toBe('en');
      }

      await expect(languageOf(neighbour)).resolves.toBe('id');

      await choose(owner, 'id').expect(204);
      await expect(languageOf(counter)).resolves.toBe('id');
    },
  );

  it.each(['counter', 'processing'] as const)(
    '028 A2: is not for %s staff to change',
    async (role) => {
      const staff = await signInStaff(await createShop(), [role]);

      await choose(staff, 'en').expect(403);
      await expect(languageOf(staff)).resolves.toBe('id');
    },
  );

  it('028 A2: is never changed from the page of someone else', async () => {
    const shop = await createShop();
    const owner = await signInStaff(shop, ['owner']);
    const colleague = await signInStaff(shop, ['owner']);
    const stranger = await signInStaff(await createShop(), ['owner']);

    for (const { browser } of [colleague, stranger]) {
      const refused = await choose(
        { browser, membership: owner.membership },
        'en',
      ).expect(409);

      expect(refused.body).toMatchObject({
        error: { code: 'SESSION_CHANGED' },
      });
    }

    for (const person of [owner, stranger]) {
      await expect(languageOf(person)).resolves.toBe('id');
    }
  });

  it('028 A2: needs an owner who is signed in and still works there', async () => {
    const shop = await createShop();
    const owner = await signInStaff(shop, ['owner']);

    await choose(
      { browser: openBrowser(), membership: owner.membership },
      'en',
    ).expect(401);

    await context.prisma.membership.update({
      where: { id: owner.membership.id },
      data: { active: false },
    });

    await choose(owner, 'en').expect(403);
    await expect(languageOf(await signInStaff(shop))).resolves.toBe('id');
  });

  it.each(['fr', 'EN', '', null, undefined, ['en']])(
    '028 A3: is never %j',
    async (language) => {
      const owner = await signInStaff(await createShop(), ['owner']);

      await choose(owner, language).expect(400);
      await expect(languageOf(owner)).resolves.toBe('id');
    },
  );
});
