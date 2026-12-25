import { randomUUID } from 'node:crypto';
import { PASSWORD, useShopApp } from './shop-fixtures';

const EVIL_ORIGIN = 'https://evil.example';

describe('Authentication (e2e)', () => {
  const context = useShopApp();
  const { openBrowser, signInAs } = context;

  const signIn = (email: string, password = PASSWORD) =>
    openBrowser().post('/api/auth/sign-in/email').send({ email, password });

  it('rejects signed-out requests', () => {
    return openBrowser()
      .get('/users/me')
      .expect(401)
      .expect({
        error: { code: 'UNAUTHORIZED', message: 'Unauthorized', details: {} },
      });
  });

  it('gives each signed-in user their own record', async () => {
    const ada = await signInAs('Ada');
    const bob = await signInAs('Bob');

    const adaResponse = await ada.browser.get('/users/me').expect(200);
    const bobResponse = await bob.browser.get('/users/me').expect(200);

    expect(adaResponse.body).toMatchObject({
      data: { name: 'Ada', email: ada.email },
    });

    expect(bobResponse.body).toMatchObject({
      data: { name: 'Bob', email: bob.email },
    });
  });

  it('refuses a session cookie after its user signs out', async () => {
    const { email } = await signInAs('Ada');

    // Sent by hand, because signing out also clears a browser's own copy.
    const cookie = (await signIn(email).expect(200)).get('Set-Cookie') ?? [];

    await openBrowser().get('/users/me').set('Cookie', cookie).expect(200);

    await openBrowser()
      .post('/api/auth/sign-out')
      .set('Cookie', cookie)
      .expect(200);

    await openBrowser().get('/users/me').set('Cookie', cookie).expect(401);
  });

  it('refuses sign-in with a wrong password', async () => {
    const { email } = await signInAs('Ada');

    await signIn(email, `${PASSWORD}!`).expect(401);
  });

  it('refuses sign-in from an origin other than the frontend', async () => {
    const { email } = await signInAs('Ada');

    await signIn(email).set('Origin', EVIL_ORIGIN).expect(403);
  });

  describe('endpoints that the app does not use', () => {
    it('lets nobody create an account', async () => {
      const email = `${randomUUID()}@example.com`;

      const signUp = () =>
        openBrowser()
          .post('/api/auth/sign-up/email')
          .send({ name: 'Eve', email, password: PASSWORD });

      await signUp().expect(404);

      await expect(
        context.prisma.user.count({ where: { email } }),
      ).resolves.toBe(0);
    });

    it.each([
      ['/update-user', { name: 'Someone else' }],
      ['/change-email', { newEmail: `${randomUUID()}@example.com` }],
      [
        '/change-password',
        { currentPassword: PASSWORD, newPassword: 'x'.repeat(12) },
      ],
      ['/delete-user', { password: PASSWORD }],
    ])('refuses %s to someone who is signed in', async (path, body) => {
      const { browser, email, userId } = await signInAs('Ada');

      await browser.post(`/api/auth${path}`).send(body).expect(404);

      await expect(
        context.prisma.user.findUnique({ where: { id: userId } }),
      ).resolves.toMatchObject({ name: 'Ada', email });

      await signIn(email).expect(200);
    });

    it('sends nobody a password reset', async () => {
      const { email, userId } = await signInAs('Ada');

      await openBrowser()
        .post('/api/auth/request-password-reset')
        .send({ email })
        .expect(404);

      await expect(
        context.prisma.verification.count({ where: { value: userId } }),
      ).resolves.toBe(0);
    });

    it.each(['/list-sessions', '/list-accounts', '/ok'])(
      'refuses GET %s',
      async (path) => {
        const { browser } = await signInAs('Ada');

        await browser.get(`/api/auth${path}`).expect(404);
      },
    );
  });
});
