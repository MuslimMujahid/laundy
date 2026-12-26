import { randomUUID } from 'node:crypto';
import type { StaffRole } from '../src/generated/prisma/client';
import { PASSWORD, type Staff, type useShopApp } from './shop-fixtures';

export type StaffMemberBody = {
  membershipId: string;
  name: string;
  email: string;
  roles: StaffRole[];
  active: boolean;
  signIn: 'ready' | 'no_password';
  secondFactor: boolean;
  revision: number;
};

export type PasswordLinkBody = { token: string; expiresAt: string };

type Changes = Record<string, unknown>;

/** What an owner and the people they add do, as requests. */
export function staffSteps(context: ReturnType<typeof useShopApp>) {
  const list = async (owner: Staff): Promise<StaffMemberBody[]> => {
    const response = await owner.browser.get('/staff').expect(200);

    return (response.body as { data: StaffMemberBody[] }).data;
  };

  const find = async (owner: Staff, membershipId: string) => {
    const member = (await list(owner)).find(
      (candidate) => candidate.membershipId === membershipId,
    );

    if (!member) {
      throw new Error('This person is not in the list');
    }

    return member;
  };

  const newMember = (changes: Changes = {}) => ({
    actionId: randomUUID(),
    name: 'Dewi',
    email: `${randomUUID()}@example.com`,
    roles: ['counter'],
    ...changes,
  });

  const sendMember = (owner: Staff, member: Changes) =>
    owner.browser
      .post('/staff')
      .send({ membershipId: owner.membership.id, ...member });

  const add = async (owner: Staff, changes: Changes = {}) => {
    const response = await sendMember(owner, newMember(changes)).expect(201);

    return (response.body as { data: StaffMemberBody }).data;
  };

  /** Keeps what isn't given as it is on the page. */
  const sendAccess = (
    owner: Staff,
    { membershipId, revision, roles, active }: StaffMemberBody,
    changes: Changes = {},
  ) =>
    owner.browser.post(`/staff/${membershipId}/access`).send({
      actionId: randomUUID(),
      membershipId: owner.membership.id,
      expectedRevision: revision,
      roles,
      active,
      ...changes,
    });

  const setAccess = async (
    owner: Staff,
    membershipId: string,
    changes: Changes,
  ) => {
    const member = await find(owner, membershipId);
    const response = await sendAccess(owner, member, changes).expect(200);

    return (response.body as { data: StaffMemberBody }).data;
  };

  const sendLink = (owner: Staff, membershipId: string) =>
    owner.browser
      .post(`/staff/${membershipId}/password-link`)
      .send({ membershipId: owner.membership.id });

  const createLink = async (owner: Staff, membershipId: string) => {
    const response = await sendLink(owner, membershipId).expect(201);

    return (response.body as { data: PasswordLinkBody }).data;
  };

  const choosePassword = (token: string, newPassword = PASSWORD) =>
    context
      .openBrowser()
      .post('/api/auth/reset-password')
      .send({ token, newPassword });

  const signIn = (email: string, password = PASSWORD) =>
    context
      .openBrowser()
      .post('/api/auth/sign-in/email')
      .send({ email, password });

  return {
    list,
    find,
    newMember,
    sendMember,
    add,
    sendAccess,
    setAccess,
    sendLink,
    createLink,
    choosePassword,
    signIn,
  };
}
