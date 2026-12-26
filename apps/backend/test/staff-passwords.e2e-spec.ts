import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import {
  STAFF_REPOSITORY,
  type IStaffRepository,
} from '../src/database/interfaces';
import { SetUpShopService } from '../src/modules/staff/services';
import { useShopApp } from './shop-fixtures';
import { staffSteps } from './staff-steps';

const DAY_MS = 24 * 60 * 60 * 1000;
const run = promisify(execFile);

describe('Password links (e2e)', () => {
  const context = useShopApp();
  const { createShop, signInStaff } = context;
  const steps = staffSteps(context);

  async function setUp() {
    const shop = await createShop();
    const owner = await signInStaff(shop, ['owner'], 'shop with a code');

    return { shop, owner, member: await steps.add(owner) };
  }

  it('works once, and only the newest one', async () => {
    const { owner, member } = await setUp();
    const first = await steps.createLink(owner, member.membershipId);
    const second = await steps.createLink(owner, member.membershipId);

    expect(second.token).not.toBe(first.token);
    await steps.choosePassword(first.token).expect(400);
    await steps.choosePassword(second.token).expect(200);
    await steps.choosePassword(second.token, 'another-password').expect(400);
    await steps.signIn(member.email).expect(200);
    await steps.signIn(member.email, 'another-password').expect(401);
  });

  it('chooses one password when used twice at the same moment', async () => {
    const { owner, member } = await setUp();
    const { token } = await steps.createLink(owner, member.membershipId);

    const responses = await Promise.all([
      steps.choosePassword(token, 'password-number-1'),
      steps.choosePassword(token, 'password-number-2'),
    ]);

    expect(responses.map(({ status }) => status).sort()).toEqual([200, 400]);

    await expect(
      context.prisma.account.count({
        where: { user: { email: member.email } },
      }),
    ).resolves.toBe(1);
  });

  it('replaces a forgotten password and ends open sessions', async () => {
    const { shop, owner } = await setUp();
    const staff = await signInStaff(shop);
    const { email } = await steps.find(owner, staff.membership.id);
    const { token } = await steps.createLink(owner, staff.membership.id);

    // The old password and session go only once a new one is chosen.
    await staff.browser.get('/shop-session').expect(200);
    await steps.choosePassword(token, 'a-new-password').expect(200);
    await staff.browser.get('/shop-session').expect(401);
    await steps.signIn(email).expect(401);
    await steps.signIn(email, 'a-new-password').expect(200);
  });

  it('refuses a password that is too short, and keeps the link', async () => {
    const { owner, member } = await setUp();
    const { token } = await steps.createLink(owner, member.membershipId);

    await steps.choosePassword(token, '1234567').expect(400);
    await steps.choosePassword(token, 'x'.repeat(129)).expect(400);
    await steps.choosePassword(token, '12345678').expect(200);
  });

  it('works for 24 hours', async () => {
    const { owner, member } = await setUp();
    const before = Date.now();

    const { token, expiresAt } = await steps.createLink(
      owner,
      member.membershipId,
    );

    const lasts = new Date(expiresAt).getTime() - before;

    expect(lasts).toBeGreaterThanOrEqual(DAY_MS);
    expect(lasts).toBeLessThan(DAY_MS + 60_000);

    const { userId } = await context.prisma.membership.findUniqueOrThrow({
      where: { id: member.membershipId },
    });

    const { count } = await context.prisma.verification.updateMany({
      where: { value: userId, expiresAt: new Date(expiresAt) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    expect(count).toBe(1);
    await steps.choosePassword(token).expect(400);
  });

  it('ends when the person is deactivated, and none can be made', async () => {
    const { owner, member } = await setUp();
    const { token } = await steps.createLink(owner, member.membershipId);

    await steps.setAccess(owner, member.membershipId, { active: false });
    await steps.choosePassword(token).expect(400);

    const refused = await steps.sendLink(owner, member.membershipId);

    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ error: { code: 'STAFF_CHANGED' } });

    await steps.setAccess(owner, member.membershipId, { active: true });
    await steps.choosePassword(token).expect(400);
    await steps.signIn(member.email).expect(401);
  });

  it('survives a change of roles', async () => {
    const { owner, member } = await setUp();
    const { token } = await steps.createLink(owner, member.membershipId);

    await steps.setAccess(owner, member.membershipId, {
      roles: ['processing'],
    });

    await steps.choosePassword(token).expect(200);
  });

  it('ends when someone becomes an owner', async () => {
    const { owner, member } = await setUp();
    const { membershipId } = member;
    const first = await steps.createLink(owner, membershipId);

    await steps.setAccess(owner, membershipId, { roles: ['owner'] });
    await steps.choosePassword(first.token).expect(400);

    // One that was made for them as an owner goes on.
    const second = await steps.createLink(owner, membershipId);

    await steps.setAccess(owner, membershipId, { roles: ['owner', 'counter'] });
    await steps.choosePassword(second.token).expect(200);
  });

  it('is stored nowhere, and who made it is', async () => {
    const { owner, member } = await setUp();
    const { token } = await steps.createLink(owner, member.membershipId);

    const tables = await context.prisma.$queryRaw<{ name: string }[]>`
      SELECT "tablename" AS "name" FROM pg_tables WHERE "schemaname" = 'public'
    `;

    expect(tables.length).toBeGreaterThan(20);

    for (const { name } of tables) {
      const [row] = await context.prisma.$queryRawUnsafe<{ count: bigint }[]>(
        `SELECT count(*) FROM "${name}" AS "t" WHERE "t"::text LIKE $1`,
        `%${token}%`,
      );

      expect({ name, count: row?.count }).toEqual({ name, count: 0n });
    }

    await expect(
      context.prisma.staffChange.findFirst({
        where: { membershipId: member.membershipId, kind: 'password_link' },
      }),
    ).resolves.toMatchObject({
      authorId: owner.membership.id,
      sessionId: owner.sessionId,
      actionId: null,
    });
  });

  it('saves neither an account nor a person when adding fails', async () => {
    const { owner } = await setUp();
    const email = `${randomUUID()}@example.com`;
    const staffRepository = context.app.get<IStaffRepository>(STAFF_REPOSITORY);
    const scope = owner.membership;

    await expect(
      staffRepository.runStaffChange(async (change) => {
        await change.addStaffMember(scope, {
          name: 'Dewi',
          email,
          roles: ['counter'],
          author: null,
          action: null,
        });

        throw new Error('The connection was lost');
      }),
    ).rejects.toThrow('The connection was lost');

    await expect(context.prisma.user.count({ where: { email } })).resolves.toBe(
      0,
    );

    await steps.add(owner, { email });
  });

  describe('commands of the operator', () => {
    const shopOptions = (changes: Record<string, string | null> = {}) =>
      Object.entries({
        provider: `Provider ${randomUUID()}`,
        shop: 'Laundry Menteng',
        'time-zone': 'Asia/Jakarta',
        mode: 'web',
        'owner-name': 'Rina',
        'owner-email': `${randomUUID()}@example.com`,
        ...changes,
      }).flatMap(([name, value]) =>
        value === null ? [] : [`--${name}`, value],
      );

    /** Runs it in its own process, as the operator does. */
    async function command(name: string, args: string[]) {
      try {
        const { stdout } = await run('bun', [
          `src/commands/${name}.ts`,
          ...args,
        ]);

        return { failed: false, output: stdout };
      } catch (error) {
        return {
          failed: true,
          output: (error as { stderr: string }).stderr,
        };
      }
    }

    const tokenIn = (output: string) =>
      /\/set-password#token=([\w-]{43})\n/.exec(output)?.[1] ?? '';

    it('creates a shop whose owner can sign in', async () => {
      const email = `${randomUUID()}@example.com`;
      const provider = `Provider ${randomUUID()}`;

      const { output } = await command(
        'create-shop',
        shopOptions({ provider, 'owner-email': email }),
      );

      await steps.choosePassword(tokenIn(output)).expect(200);
      await steps.signIn(email).expect(200);

      await expect(
        context.prisma.shop.findMany({
          where: { provider: { name: provider } },
          include: { memberships: { include: { roles: true } } },
        }),
      ).resolves.toMatchObject([
        {
          name: 'Laundry Menteng',
          timeZone: 'Asia/Jakarta',
          operatingMode: 'web',
          memberships: [{ active: true, roles: [{ role: 'owner' }] }],
        },
      ]);
    });

    it.each<[string, Record<string, string | null>, string]>([
      ['an unknown time zone', { 'time-zone': 'Asia/Nowhere' }, 'time-zone'],
      ['a missing option', { mode: null }, 'mode'],
      ['an unknown option', { colour: 'red' }, 'colour'],
      ['no email address', { 'owner-email': 'rina' }, 'owner-email'],
    ])('creates nothing with %s', async (_, changes, named) => {
      const provider = `Provider ${randomUUID()}`;

      const { failed, output } = await command(
        'create-shop',
        shopOptions({ provider, ...changes }),
      );

      expect(failed).toBe(true);
      expect(output).toContain(named);

      await expect(
        context.prisma.provider.count({ where: { name: provider } }),
      ).resolves.toBe(0);
    });

    it('creates nothing for an address in use', async () => {
      const { member } = await setUp();
      const provider = `Provider ${randomUUID()}`;

      await expect(
        context.app.get(SetUpShopService).create({
          providerName: provider,
          shop: {
            name: 'Shop',
            timeZone: 'Asia/Jakarta',
            operatingMode: 'web',
          },
          owner: { name: 'Rina', email: member.email },
        }),
      ).rejects.toMatchObject({ code: 'EMAIL_TAKEN' });

      await expect(
        context.prisma.provider.count({ where: { name: provider } }),
      ).resolves.toBe(0);
    });

    it('makes a link for an owner who forgot their password', async () => {
      const { owner } = await setUp();
      const { email } = await steps.find(owner, owner.membership.id);

      const { output } = await command('create-owner-link', [
        ` ${email.toUpperCase()} `,
      ]);

      await steps.choosePassword(tokenIn(output), 'a-new-password').expect(200);
      await steps.signIn(email, 'a-new-password').expect(200);
    });

    it('013: makes an owner of someone at the shop, and links them', async () => {
      const { shop, owner, member } = await setUp();
      const former = await signInStaff(shop, ['owner', 'counter']);
      const { email } = await steps.find(owner, former.membership.id);

      await steps.setAccess(owner, former.membership.id, { active: false });

      for (const address of [member.email, email]) {
        const { output } = await command('create-owner-link', [
          address,
          '--make-owner',
        ]);

        await steps
          .choosePassword(tokenIn(output), 'a-new-password')
          .expect(200);
      }

      await expect(
        steps.find(owner, member.membershipId),
      ).resolves.toMatchObject({
        active: true,
        roles: ['counter', 'owner'],
        revision: member.revision + 1,
      });

      await expect(
        steps.find(owner, former.membership.id),
      ).resolves.toMatchObject({ active: true, roles: ['counter', 'owner'] });
    });

    it("013: adds an owner whom the shop's records don't know", async () => {
      const { shop, owner, member } = await setUp();
      const email = `${randomUUID()}@example.com`;

      const add = (changes: Record<string, string> = {}) =>
        command(
          'add-owner',
          Object.entries({
            'shop-id': shop.shop.id,
            'owner-name': 'Rina',
            'owner-email': email,
            ...changes,
          }).map(([name, value]) => `--${name}=${value}`),
        );

      const before = await steps.list(owner);

      for (const [changes, reason] of [
        [{ 'shop-id': randomUUID() }, 'No shop has this ID'],
        [{ 'shop-id': 'Menteng' }, 'shop-id must be the ID'],
        [{ 'owner-email': member.email }, 'already signs in'],
      ] as const) {
        const { failed, output } = await add(changes);

        expect(failed).toBe(true);
        expect(output).toContain(reason);
      }

      await expect(steps.list(owner)).resolves.toEqual(before);

      const { output } = await add();

      await steps.choosePassword(tokenIn(output)).expect(200);
      await steps.signIn(email).expect(200);

      expect(await steps.list(owner)).toContainEqual(
        expect.objectContaining({
          name: 'Rina',
          email,
          roles: ['owner'],
          active: true,
        }),
      );
    });

    it('makes no link for anyone else', async () => {
      const { shop, owner, member } = await setUp();
      const former = await signInStaff(shop, ['owner']);
      const setUpShop = context.app.get(SetUpShopService);

      const { email } = await steps.find(owner, former.membership.id);

      await steps.setAccess(owner, former.membership.id, { active: false });

      for (const address of [member.email, email, 'nobody@example.com']) {
        await expect(
          setUpShop.createOwnerLink(address, { resetSecondFactor: true }),
        ).rejects.toMatchObject({
          code: 'BAD_REQUEST',
        });
      }
    });
  });
});
