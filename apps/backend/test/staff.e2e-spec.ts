import { randomUUID } from 'node:crypto';
import { addMember } from '../scripts/trial-shop';
import type { StaffRole } from '../src/generated/prisma/client';
import {
  exampleOrder,
  useShopApp,
  type Staff,
  type SignInPlace,
} from './shop-fixtures';
import { staffSteps, type StaffMemberBody } from './staff-steps';

const MIXED_CASE = 'Dewi.Two@Example.com';

describe('Staff access (e2e)', () => {
  const context = useShopApp();
  const { createShop, signInStaff, save } = context;
  const steps = staffSteps(context);

  async function setUp(providerId?: string) {
    const shop = await createShop(providerId);
    const owner = await signInStaff(shop, ['owner'], 'shop with a code');

    return { shop, owner };
  }

  const historyOf = (membershipId: string) =>
    context.prisma.staffChange.findMany({
      where: { membershipId },
      orderBy: { createdAt: 'asc' },
    });

  const accountOf = (membershipId: string) =>
    context.prisma.user.findFirstOrThrow({
      where: { memberships: { some: { id: membershipId } } },
    });

  describe('adding someone', () => {
    it('lets them choose a password and work with their roles', async () => {
      const { shop, owner } = await setUp();

      const dewi = await steps.add(owner, {
        name: '  Dewi   Lestari ',
        roles: ['processing', 'counter'],
      });

      expect(dewi).toEqual({
        membershipId: expect.any(String) as string,
        name: 'Dewi Lestari',
        email: dewi.email,
        roles: ['counter', 'processing'],
        active: true,
        signIn: 'no_password',
        secondFactor: false,
        revision: 1,
      });

      await steps.signIn(dewi.email).expect(401);

      const { token } = await steps.createLink(owner, dewi.membershipId);

      await steps.choosePassword(token).expect(200);

      const membership = await context.prisma.membership.findUniqueOrThrow({
        where: { id: dewi.membershipId },
      });

      const { browser } = await context.openShopBrowser(membership);
      const sessionId = await context.signInOn(browser, dewi.email);
      const staff: Staff = { browser, sessionId, membership };
      const ticket = await save(staff, exampleOrder(shop));

      const paid = await browser
        .post(`/tickets/${ticket.id}/payment`)
        .send({
          actionId: randomUUID(),
          membershipId: membership.id,
          amountIdr: ticket.totalIdr,
          method: 'cash',
        })
        .expect(200);

      expect(paid.body).toMatchObject({
        data: { payment: { staffName: 'Dewi Lestari' } },
      });

      await expect(steps.find(owner, dewi.membershipId)).resolves.toMatchObject(
        { signIn: 'ready' },
      );
    });

    it('lists every role in the same order', async () => {
      const { owner } = await setUp();
      const roles = ['owner', 'processing', 'counter'];

      await expect(steps.add(owner, { roles })).resolves.toMatchObject({
        roles: ['counter', 'processing', 'owner'],
      });
    });

    it('records who added them, with which access', async () => {
      const { owner } = await setUp();
      const { membershipId } = await steps.add(owner);

      await expect(historyOf(membershipId)).resolves.toMatchObject([
        {
          kind: 'added',
          roles: ['counter'],
          active: true,
          authorId: owner.membership.id,
          sessionId: owner.sessionId,
          actionId: expect.any(String) as string,
        },
      ]);
    });

    it('adds them once when the request is repeated', async () => {
      const { owner } = await setUp();
      const member = steps.newMember({ roles: ['counter', 'processing'] });

      const responses = await Promise.all([
        steps.sendMember(owner, member),
        steps.sendMember(owner, member),
        steps.sendMember(owner, {
          ...member,
          roles: ['processing', 'counter'],
        }),
      ]);

      expect(responses.map(({ status }) => status)).toEqual([201, 201, 201]);
      expect(responses[1]?.body).toEqual(responses[0]?.body);
      expect(responses[2]?.body).toEqual(responses[0]?.body);
      await expect(steps.list(owner)).resolves.toHaveLength(2);
    });

    it('returns them as they are now when repeated later', async () => {
      const { owner } = await setUp();
      const member = steps.newMember();
      const { membershipId } = await steps.add(owner, member);

      await steps.setAccess(owner, membershipId, { roles: ['processing'] });

      const repeat = await steps.sendMember(owner, member).expect(201);

      expect(repeat.body).toMatchObject({
        data: { membershipId, roles: ['processing'], revision: 2 },
      });
    });

    it.each<[string, Record<string, unknown>]>([
      ['name', { name: 'Someone else' }],
      ['email address', { email: `${randomUUID()}@example.com` }],
      ['roles', { roles: ['owner'] }],
    ])('refuses the same action with another %s', async (_, changes) => {
      const { owner } = await setUp();
      const member = steps.newMember();

      await steps.sendMember(owner, member).expect(201);

      const response = await steps
        .sendMember(owner, { ...member, ...changes })
        .expect(409);

      expect(response.body).toMatchObject({
        error: { code: 'ACTION_CONTENT_MISMATCH' },
      });

      await expect(steps.list(owner)).resolves.toHaveLength(2);
    });

    it.each<[string, Record<string, unknown>]>([
      ['no name', { name: '  ' }],
      ['a name that is too long', { name: 'x'.repeat(101) }],
      ['a name with a NUL character', { name: 'De\0wi' }],
      ['no email address', { email: undefined }],
      ['an address without a domain', { email: 'dewi' }],
      ['an address that sign-in refuses', { email: 'de!wi@example.com' }],
      ['an address that is too long', { email: `${'x'.repeat(250)}@a.co` }],
      ['no role', { roles: [] }],
      ['an unknown role', { roles: ['manager'] }],
      ['the same role twice', { roles: ['counter', 'counter'] }],
      ['roles that are not a list', { roles: 'counter' }],
      ['no action ID', { actionId: undefined }],
    ])('refuses %s', async (_, changes) => {
      const { owner } = await setUp();

      const response = await steps
        .sendMember(owner, steps.newMember(changes))
        .expect(400);

      expect(response.body).toMatchObject({ error: { code: 'BAD_REQUEST' } });
      await expect(steps.list(owner)).resolves.toHaveLength(1);
    });

    it.each(["o'brien", 'a.b-c+d_e', '7'])(
      'accepts the address %s, and so does sign-in',
      async (local) => {
        const { owner } = await setUp();
        const email = `${local}@${randomUUID()}.example.com`;
        const { membershipId } = await steps.add(owner, { email });
        const { token } = await steps.createLink(owner, membershipId);

        await steps.choosePassword(token).expect(200);
        await steps.signIn(email).expect(200);
      },
    );
  });

  describe('an email address in use', () => {
    it('is refused here and at another shop, in any letter case', async () => {
      const { owner } = await setUp();
      const { owner: other } = await setUp();
      const email = `${randomUUID()}.${MIXED_CASE}`;
      const added = await steps.add(owner, { email });

      expect(added.email).toBe(email.toLowerCase());

      for (const sender of [owner, other]) {
        const response = await steps
          .sendMember(sender, steps.newMember({ email: email.toUpperCase() }))
          .expect(409);

        expect(response.body).toMatchObject({ error: { code: 'EMAIL_TAKEN' } });
      }

      await expect(steps.list(other)).resolves.toHaveLength(1);
    });

    it('goes to one of two shops at the same moment', async () => {
      const [first, second] = await Promise.all([setUp(), setUp()]);

      for (let round = 0; round < 10; round += 1) {
        const email = `${randomUUID()}@example.com`;

        const responses = await Promise.all(
          [first, second].map(({ owner }) =>
            steps.sendMember(owner, steps.newMember({ email })),
          ),
        );

        expect(responses.map(({ status }) => status).sort()).toEqual([
          201, 409,
        ]);

        await expect(
          context.prisma.membership.count({ where: { user: { email } } }),
        ).resolves.toBe(1);
      }
    });
  });

  describe('the list', () => {
    it('shows everyone at this shop only, by name', async () => {
      const { shop, owner } = await setUp();
      const { owner: sibling } = await setUp(shop.shop.providerId);

      await steps.add(sibling, { name: 'Aaron' });

      const budi = await steps.add(owner, { name: 'Budi' });
      const agus = await steps.add(owner, { name: 'agus' });

      await steps.setAccess(owner, agus.membershipId, { active: false });

      await expect(steps.list(owner)).resolves.toEqual([
        { ...agus, active: false, revision: 2 },
        budi,
        expect.objectContaining({
          membershipId: owner.membership.id,
          name: 'Staff',
          roles: ['owner'],
          signIn: 'ready',
        }),
      ]);
    });
  });

  describe('changing roles', () => {
    it('counts from the next request, without signing in again', async () => {
      const { shop, owner } = await setUp();
      const staff = await signInStaff(shop, ['counter']);
      const ticket = await save(staff, exampleOrder(shop));

      const changed = await steps.setAccess(owner, staff.membership.id, {
        roles: ['processing'],
      });

      expect(changed).toMatchObject({
        roles: ['processing'],
        active: true,
        revision: 2,
      });

      await staff.browser
        .post(`/tickets/${ticket.id}/payment`)
        .send({
          actionId: randomUUID(),
          membershipId: staff.membership.id,
          amountIdr: ticket.totalIdr,
          method: 'cash',
        })
        .expect(403);

      const [line] = ticket.lines;

      await staff.browser
        .post(`/tickets/${ticket.id}/lines/${line?.id}/progress`)
        .send({
          actionId: randomUUID(),
          membershipId: staff.membership.id,
          change: 'start',
          expectedRevision: 1,
        })
        .expect(200);

      await expect(historyOf(staff.membership.id)).resolves.toMatchObject([
        {
          kind: 'access',
          roles: ['processing'],
          active: true,
          authorId: owner.membership.id,
          sessionId: owner.sessionId,
        },
      ]);
    });

    it('takes a code to let an owner in, and only then', async () => {
      const { shop, owner } = await setUp();
      const passwordOnly = await signInStaff(shop, ['owner']);
      const member = await steps.add(passwordOnly);
      const other = await steps.add(owner, { roles: ['owner'] });
      const former = await steps.add(owner, { roles: ['owner'] });

      const deactivated = await steps.setAccess(owner, former.membershipId, {
        active: false,
      });

      const newOwner = steps.newMember({ roles: ['counter', 'owner'] });

      for (const response of await Promise.all([
        steps.sendMember(passwordOnly, newOwner),
        steps.sendAccess(passwordOnly, member, { roles: ['owner'] }),
        steps.sendAccess(passwordOnly, deactivated, { active: true }),
        steps.sendLink(passwordOnly, other.membershipId),
      ])) {
        expect(response.status).toBe(403);

        expect(response.body).toMatchObject({
          error: { code: 'SECOND_FACTOR_REQUIRED' },
        });
      }

      await expect(steps.list(owner)).resolves.toHaveLength(5);

      await expect(steps.find(owner, member.membershipId)).resolves.toEqual(
        member,
      );

      // Everything else about the staff is still possible.
      await steps.createLink(passwordOnly, member.membershipId);

      await steps.setAccess(passwordOnly, other.membershipId, {
        roles: ['owner', 'counter'],
      });

      await steps.setAccess(passwordOnly, other.membershipId, {
        roles: ['counter'],
      });

      await steps.sendMember(owner, newOwner).expect(201);
    });

    it('is possible for an owner who is elsewhere', async () => {
      const shop = await createShop();
      const owner = await signInStaff(shop, ['owner'], 'remote');
      const { membershipId } = await steps.add(owner);

      await steps.setAccess(owner, membershipId, { roles: ['owner'] });
      await steps.createLink(owner, membershipId);
      await expect(steps.list(owner)).resolves.toHaveLength(2);
    });

    it('happens once when the request is repeated', async () => {
      const { owner } = await setUp();
      const member = await steps.add(owner);
      const actionId = randomUUID();
      const change = { actionId, roles: ['processing', 'counter'] };

      const responses = await Promise.all([
        steps.sendAccess(owner, member, change),
        steps.sendAccess(owner, member, change),
        steps.sendAccess(owner, member, {
          actionId,
          roles: ['counter', 'processing'],
        }),
      ]);

      expect(responses.map(({ status }) => status)).toEqual([200, 200, 200]);

      await expect(
        steps.find(owner, member.membershipId),
      ).resolves.toMatchObject({ revision: 2 });
    });

    it('refuses the same action with other content', async () => {
      const { owner } = await setUp();
      const member = await steps.add(owner);
      const other = await steps.add(owner);
      const actionId = randomUUID();

      await steps
        .sendAccess(owner, member, { actionId, roles: ['owner'] })
        .expect(200);

      const changed = [
        steps.sendAccess(owner, member, { actionId, roles: ['processing'] }),
        steps.sendAccess(owner, member, {
          actionId,
          roles: ['owner'],
          active: false,
        }),
        steps.sendAccess(owner, member, {
          actionId,
          roles: ['owner'],
          expectedRevision: 2,
        }),
        steps.sendAccess(owner, other, { actionId, roles: ['owner'] }),
        steps.sendMember(owner, steps.newMember({ actionId })),
      ];

      for (const response of await Promise.all(changed)) {
        expect(response.status).toBe(409);

        expect(response.body).toMatchObject({
          error: { code: 'ACTION_CONTENT_MISMATCH' },
        });
      }
    });

    it('refuses a change based on an old page', async () => {
      const { shop, owner } = await setUp();
      const second = await signInStaff(shop, ['owner']);
      const member = await steps.add(owner);

      await steps
        .sendAccess(owner, member, { roles: ['processing'] })
        .expect(200);

      const response = await steps
        .sendAccess(second, member, { roles: ['owner'] })
        .expect(409);

      expect(response.body).toMatchObject({ error: { code: 'STAFF_CHANGED' } });

      await expect(
        steps.find(owner, member.membershipId),
      ).resolves.toMatchObject({ roles: ['processing'], revision: 2 });
    });

    it.each<[string, Record<string, unknown>]>([
      ['no difference', {}],
      ['no role', { roles: [] }],
      ['an unknown role', { roles: ['manager'] }],
      ['the same role twice', { roles: ['owner', 'owner'] }],
      ['activity that is not true or false', { active: 'false' }],
      ['no activity', { active: undefined, roles: ['owner'] }],
      ['no revision', { expectedRevision: undefined, roles: ['owner'] }],
    ])('refuses %s', async (_, changes) => {
      const { owner } = await setUp();
      const member = await steps.add(owner);

      const response = await steps
        .sendAccess(owner, member, changes)
        .expect(400);

      expect(response.body).toMatchObject({ error: { code: 'BAD_REQUEST' } });

      await expect(steps.find(owner, member.membershipId)).resolves.toEqual(
        member,
      );
    });
  });

  describe('deactivating someone', () => {
    it('signs them out everywhere, also after they come back', async () => {
      const { shop, owner } = await setUp();
      const staff = await signInStaff(shop);
      const { email } = await accountOf(staff.membership.id);

      await staff.browser.get('/shop-session').expect(200);
      await steps.setAccess(owner, staff.membership.id, { active: false });
      await staff.browser.get('/shop-session').expect(401);

      const { browser } = await context.openShopBrowser(staff.membership);

      await context.signInOn(browser, email);
      await browser.get('/shop-session').expect(403);
      await steps.setAccess(owner, staff.membership.id, { active: true });
      await browser.get('/shop-session').expect(200);
      await staff.browser.get('/shop-session').expect(401);
    });

    it('leaves the sessions of everyone else alone', async () => {
      const { shop, owner } = await setUp();
      const staff = await signInStaff(shop);
      const colleague = await signInStaff(shop);

      await steps.setAccess(owner, staff.membership.id, { active: false });
      await colleague.browser.get('/shop-session').expect(200);
      await owner.browser.get('/shop-session').expect(200);
    });

    it('keeps their name in the history of a ticket', async () => {
      const { shop, owner } = await setUp();
      const staff = await signInStaff(shop);
      const colleague = await signInStaff(shop);
      const ticket = await save(staff, exampleOrder(shop));

      await staff.browser
        .post(`/tickets/${ticket.id}/payment`)
        .send({
          actionId: randomUUID(),
          membershipId: staff.membership.id,
          amountIdr: ticket.totalIdr,
          method: 'cash',
        })
        .expect(200);

      await steps.setAccess(owner, staff.membership.id, { active: false });

      const response = await colleague.browser
        .get(`/tickets/by-reference/${ticket.reference}`)
        .expect(200);

      expect(response.body).toMatchObject({
        data: { payment: { staffName: 'Staff' } },
      });
    });
  });

  describe('who may do this', () => {
    const everyRequest = (
      staff: Pick<Staff, 'browser' | 'membership'>,
      target: StaffMemberBody,
    ) => {
      const sender = staff as Staff;

      return [
        staff.browser.get('/staff'),
        steps.sendMember(sender, steps.newMember()),
        steps.sendAccess(sender, target, { roles: ['owner'] }),
        steps.sendLink(sender, target.membershipId),
      ];
    };

    const countOf = async (owner: Staff, target: StaffMemberBody) => ({
      staff: await steps.list(owner),
      history: await historyOf(target.membershipId),
    });

    it.each<[string, StaffRole[], SignInPlace]>([
      ['counter staff', ['counter'], 'shop'],
      ['processing staff', ['processing'], 'shop'],
      ['combined staff elsewhere', ['counter', 'processing'], 'remote'],
      ['an owner with only a password', ['owner'], 'password only elsewhere'],
    ])('refuses %s', async (_, roles, kind) => {
      const { shop, owner } = await setUp();
      const target = await steps.add(owner);
      const staff = await signInStaff(shop, roles, kind);
      const before = await countOf(owner, target);

      for (const response of await Promise.all(everyRequest(staff, target))) {
        expect(response.status).toBe(403);
        expect(response.body).toMatchObject({ error: { code: 'FORBIDDEN' } });
      }

      await expect(countOf(owner, target)).resolves.toEqual(before);
    });

    it('refuses an expired session', async () => {
      const { shop, owner } = await setUp();
      const target = await steps.add(owner);
      const expired = await signInStaff(shop, ['owner']);

      await context.prisma.session.update({
        where: { id: expired.sessionId },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });

      for (const response of await Promise.all(everyRequest(expired, target))) {
        expect(response.status).toBe(401);
      }
    });

    it.each(['the same provider', 'another provider'])(
      'finds nobody at another shop of %s',
      async (provider) => {
        const { shop, owner } = await setUp();

        const { owner: other } = await setUp(
          provider === 'the same provider' ? shop.shop.providerId : undefined,
        );

        const target = await steps.add(other);
        const before = await countOf(other, target);

        for (const response of await Promise.all([
          steps.sendAccess(owner, target, { roles: ['owner'] }),
          steps.sendLink(owner, target.membershipId),
        ])) {
          expect(response.status).toBe(404);
          expect(response.body).toMatchObject({ error: { code: 'NOT_FOUND' } });
        }

        await expect(countOf(other, target)).resolves.toEqual(before);
      },
    );

    it('refuses owners who change themselves', async () => {
      const { owner } = await setUp();
      const self = await steps.find(owner, owner.membership.id);

      for (const response of await Promise.all([
        steps.sendAccess(owner, self, { active: false }),
        steps.sendAccess(
          owner,
          { ...self, membershipId: self.membershipId.toUpperCase() },
          { roles: ['counter'] },
        ),
        steps.sendLink(owner, self.membershipId),
      ])) {
        expect(response.status).toBe(409);
        expect(response.body).toMatchObject({ error: { code: 'OWN_ACCESS' } });
      }

      await expect(steps.list(owner)).resolves.toEqual([self]);
    });

    it('refuses a page of someone who is no longer signed in', async () => {
      const { shop, owner } = await setUp();
      const second = await signInStaff(shop, ['owner']);
      const target = await steps.add(owner);
      const before = await countOf(owner, target);
      const page = { browser: second.browser, membership: owner.membership };
      const [, ...changes] = everyRequest(page, target);

      for (const response of await Promise.all(changes)) {
        expect(response.status).toBe(409);

        expect(response.body).toMatchObject({
          error: { code: 'SESSION_CHANGED' },
        });
      }

      await expect(countOf(owner, target)).resolves.toEqual(before);
    });

    it('keeps two memberships of one account apart', async () => {
      const { shop, owner } = await setUp();
      const { shop: otherShop, owner: other } = await setUp();
      const staff = await signInStaff(shop);

      const elsewhere = await addMember(
        context.prisma,
        otherShop,
        staff.membership.userId,
        ['counter'],
      );

      await steps.setAccess(owner, staff.membership.id, { roles: ['owner'] });

      await expect(steps.find(other, elsewhere.id)).resolves.toMatchObject({
        roles: ['counter'],
        revision: 1,
      });
    });
  });
});
