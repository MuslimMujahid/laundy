import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import type { Prisma } from '../../generated/prisma/client';
import type { PrismaService } from '../prisma';

export type AuthOptions = {
  /** Session-signing secret (BACKEND_AUTH_SECRET). */
  secret: string;
  /** Public base URL of this server (BACKEND_AUTH_URL). */
  baseURL: string;
  /** Origins allowed to call auth endpoints with credentials. */
  trustedOrigins: string[];
};

/**
 * Everything the app uses. Better Auth has many more, such as signing up,
 * changing one's name or deleting one's account. Those would let people in
 * without an owner, or change the name that the history shows.
 */
const OPEN_PATHS = [
  '/sign-in/email',
  '/sign-out',
  '/get-session',
  '/reset-password',
];

/** Also works inside a transaction. */
export function createAdapter(db: PrismaService | Prisma.TransactionClient) {
  return prismaAdapter(db, { provider: 'postgresql', transaction: true });
}

/**
 * Builds the Better Auth instance. Better Auth owns the identity tables
 * (user/session/account/verification) through the Prisma adapter; application
 * code never writes them directly.
 * The return type is intentionally inferred: Better Auth's `Auth<O>` is
 * invariant in its options, so the concrete instance type flows into
 * `@thallesp/nestjs-better-auth`'s generic `AuthModuleOptions<A>`.
 */
export function createAuth(prisma: PrismaService, options: AuthOptions) {
  return betterAuth({
    database: createAdapter(prisma),
    emailAndPassword: {
      enabled: true,
      revokeSessionsOnPasswordReset: true,
    },
    // A password link is as good as a password until it is used.
    verification: { storeIdentifier: 'hashed' },
    hooks: {
      before: createAuthMiddleware(({ path }) => {
        if (!OPEN_PATHS.includes(path)) {
          throw new APIError('NOT_FOUND');
        }

        return Promise.resolve();
      }),
    },
    secret: options.secret,
    baseURL: options.baseURL,
    trustedOrigins: options.trustedOrigins,
    // Better Auth skips this check when NODE_ENV is "test" unless it is set,
    // which would leave trustedOrigins untested.
    advanced: { disableOriginCheck: false },
  });
}

export type Auth = ReturnType<typeof createAuth>;
