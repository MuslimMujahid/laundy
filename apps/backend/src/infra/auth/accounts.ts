import { randomBytes } from 'node:crypto';
import { createInternalAdapter } from 'better-auth/db';
import type { Prisma } from '../../generated/prisma/client';
import { createAdapter, type Auth } from './auth';

export type NewAccount = { name: string; email: string };

/** What Better Auth's `POST /reset-password` looks a token up by. */
const PASSWORD_LINK_PREFIX = 'reset-password:';

/**
 * Better Auth's writes to its own tables, as part of one of our transactions.
 * An account and what it may do are then saved together or not at all.
 */
export async function accountsIn(auth: Auth, tx: Prisma.TransactionClient) {
  const { options, logger, generateId } = await auth.$context;
  const adapter = createAdapter(tx)(options);

  const accounts = createInternalAdapter(adapter, {
    options,
    logger,
    hooks: [],
    generateId,
  });

  /** Ends the links that this person could still choose a password with. */
  async function endPasswordLinks(userId: string): Promise<void> {
    await adapter.deleteMany({
      model: 'verification',
      where: [{ field: 'value', value: userId }],
    });
  }

  return {
    async isEmailInUse(email: string): Promise<boolean> {
      return (await accounts.findUserByEmail(email)) !== null;
    },

    /** Nobody can sign in with it until its person has chosen a password. */
    async create(account: NewAccount): Promise<string> {
      const user = await accounts.createUser(
        { ...account, emailVerified: false },
        { method: 'admin' },
      );

      return user.id;
    },

    async endSessions(userId: string): Promise<void> {
      await accounts.deleteUserSessions(userId);
    },

    async endOtherSessions(userId: string, sessionId: string): Promise<void> {
      await adapter.deleteMany({
        model: 'session',
        where: [
          { field: 'userId', value: userId },
          { field: 'id', operator: 'ne', value: sessionId },
        ],
      });
    },

    /** Does nothing if the session has just ended. */
    async moveSessionEnd(sessionId: string, expiresAt: Date): Promise<void> {
      await adapter.updateMany({
        model: 'session',
        where: [{ field: 'id', value: sessionId }],
        update: { expiresAt },
      });
    },

    /** From now on, a password is enough to sign in. */
    async endSecondFactor(userId: string): Promise<void> {
      await adapter.deleteMany({
        model: 'twoFactor',
        where: [{ field: 'userId', value: userId }],
      });

      await accounts.updateUser(userId, { twoFactorEnabled: false });
    },

    endPasswordLinks,

    /**
     * For everyone: nobody is signed in any more, and nobody can sign in before
     * they have chosen a new password with a new link.
     */
    async endEveryWayIn(): Promise<void> {
      await adapter.deleteMany({ model: 'verification', where: [] });
      await adapter.deleteMany({ model: 'account', where: [] });
      await adapter.deleteMany({ model: 'session', where: [] });
    },

    /** Returns the token, which is stored only as a hash. Ends earlier links. */
    async createPasswordLink(userId: string, expiresAt: Date): Promise<string> {
      const token = randomBytes(32).toString('base64url');

      await endPasswordLinks(userId);

      await accounts.createVerificationValue({
        identifier: `${PASSWORD_LINK_PREFIX}${token}`,
        value: userId,
        expiresAt,
      });

      return token;
    },
  };
}
