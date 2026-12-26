import { randomUUID } from 'node:crypto';
import type { StaffRole } from '../src/generated/prisma/client';
import { codeFrom } from './authenticator';
import {
  PASSWORD,
  type SignInPlace,
  type Staff,
  type useShopApp,
} from './shop-fixtures';
import type { TrialShop } from '../scripts/trial-shop';

type Browser = Staff['browser'];

export type SetUpBody = { uri: string; recoveryCodes: string[] };

export type ComputerBody = {
  id: string;
  name: string;
  registeredAt: string;
  registeredBy: string;
  removedAt: string | null;
  removedBy: string | null;
  isCurrent: boolean;
};

/** What people do to get in, as requests. */
export function sessionSteps(context: ReturnType<typeof useShopApp>) {
  // Only there once the app has started.
  const prisma = () => context.prisma;

  const emailOf = async ({ membership }: Pick<Staff, 'membership'>) => {
    const { email } = await prisma().user.findUniqueOrThrow({
      where: { id: membership.userId },
    });

    return email;
  };

  const enterPassword = (browser: Browser, email: string, more: object = {}) =>
    browser
      .post('/api/auth/sign-in/email')
      .send({ email, password: PASSWORD, ...more });

  const enterCode = (browser: Browser, code: string, more: object = {}) =>
    browser.post('/api/auth/two-factor/verify-totp').send({ code, ...more });

  const enterRecoveryCode = (browser: Browser, code: string) =>
    browser.post('/api/auth/two-factor/verify-backup-code').send({ code });

  const sendSetUp = (browser: Browser, password = PASSWORD) =>
    browser.post('/second-factor/set-up').send({ password });

  const startSetUp = async (browser: Browser): Promise<SetUpBody> => {
    const response = await sendSetUp(browser).expect(201);

    return (response.body as { data: SetUpBody }).data;
  };

  const confirm = (browser: Browser, code: string) =>
    browser.post('/second-factor/confirm').send({ code });

  const setUp = async (browser: Browser): Promise<SetUpBody> => {
    const app = await startSetUp(browser);

    await confirm(browser, codeFrom(app.uri)).expect(204);

    return app;
  };

  /** Someone with two-step sign-in, and the app and codes that they use. */
  const signInWithApp = async (
    shop: TrialShop,
    roles: StaffRole[] = ['owner'],
    where: SignInPlace = 'password only elsewhere',
  ) => {
    const staff = await context.signInStaff(shop, roles, where);
    const app = await setUp(staff.browser);
    const email = await emailOf(staff);

    const { id: sessionId } = await prisma().session.findFirstOrThrow({
      where: { userId: staff.membership.userId },
    });

    return { ...staff, sessionId, app, email };
  };

  const passwordChosen = (staff: Pick<Staff, 'membership'>, daysAgo: number) =>
    prisma().account.updateMany({
      where: { userId: staff.membership.userId },
      data: { updatedAt: new Date(Date.now() - daysAgo * 86_400_000) },
    });

  const sendComputer = (
    { browser, membership }: Pick<Staff, 'browser' | 'membership'>,
    more: object = {},
  ) =>
    browser.post('/shop-computers').send({
      actionId: randomUUID(),
      membershipId: membership.id,
      name: 'Counter',
      ...more,
    });

  const register = async (owner: Staff, more: object = {}) => {
    const response = await sendComputer(owner, more).expect(201);

    return (response.body as { data: ComputerBody }).data;
  };

  const listComputers = async (owner: Staff): Promise<ComputerBody[]> => {
    const response = await owner.browser.get('/shop-computers').expect(200);

    return (response.body as { data: ComputerBody[] }).data;
  };

  const sendRemoval = ({ browser, membership }: Staff, computerId: string) =>
    browser
      .post(`/shop-computers/${computerId}/remove`)
      .send({ membershipId: membership.id });

  const sendReset = (
    { browser, membership }: Staff,
    membershipId: string,
    more: object = {},
  ) =>
    browser.post(`/staff/${membershipId}/second-factor/reset`).send({
      actionId: randomUUID(),
      membershipId: membership.id,
      ...more,
    });

  return {
    emailOf,
    enterPassword,
    enterCode,
    enterRecoveryCode,
    sendSetUp,
    startSetUp,
    confirm,
    setUp,
    signInWithApp,
    passwordChosen,
    sendComputer,
    register,
    listComputers,
    sendRemoval,
    sendReset,
  };
}
