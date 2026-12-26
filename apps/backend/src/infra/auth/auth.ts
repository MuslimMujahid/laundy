import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
} from 'better-auth/api';
import { twoFactor } from 'better-auth/plugins';
import type { Prisma } from '../../generated/prisma/client';
import {
  hashShopComputerKey,
  idleExpiry,
  latestExpiry,
  LONGEST_SESSION_HOURS,
  SHOP_COMPUTER_COOKIE,
  SHOP_COMPUTER_COOKIE_AGE,
} from '../../shared/sessions';
import type { PrismaService } from '../prisma';

export type AuthOptions = {
  /** Session-signing secret (BACKEND_AUTH_SECRET). */
  secret: string;
  /** Public base URL of this server (BACKEND_AUTH_URL). */
  baseURL: string;
  /** Origins allowed to call auth endpoints with credentials. */
  trustedOrigins: string[];
};

/** Both create a session only after checking a code. */
const SECOND_FACTOR_PATHS = [
  '/two-factor/verify-totp',
  '/two-factor/verify-backup-code',
];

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
  ...SECOND_FACTOR_PATHS,
];

/** Our own endpoint for this first checks who may set up a second factor. */
const SERVER_ONLY_PATHS = ['/two-factor/enable'];

/** What the hooks below need of a request to Better Auth. */
type SignInContext = {
  path?: string;
  context: {
    createAuthCookie: (
      name: string,
      attributes: typeof SHOP_COMPUTER_COOKIE_AGE,
    ) => { name: string; attributes: object };
  };
  getCookie: (name: string) => string | null | undefined;
  setCookie: (name: string, value: string, attributes: object) => unknown;
};

/**
 * The ID of the shop computer on which someone of that shop signs in. This only
 * says where they are. What they may do there is checked for every request.
 */
async function findShopComputer(
  prisma: PrismaService,
  userId: string,
  { context, getCookie, setCookie }: SignInContext,
): Promise<string | null> {
  const { name, attributes } = context.createAuthCookie(
    SHOP_COMPUTER_COOKIE,
    SHOP_COMPUTER_COOKIE_AGE,
  );

  const key = getCookie(name);

  if (!key) {
    return null;
  }

  const computer = await prisma.shopComputer.findFirst({
    where: {
      keyHash: hashShopComputerKey(key),
      removedAt: null,
      shop: { memberships: { some: { userId } } },
    },
    select: { id: true },
  });

  if (!computer) {
    return null;
  }

  // Counts the days again, so a computer in use stays registered.
  setCookie(name, key, attributes);

  return computer.id;
}

/** Also works inside a transaction. */
export function createAdapter(db: PrismaService | Prisma.TransactionClient) {
  return prismaAdapter(db, { provider: 'postgresql', transaction: true });
}

/**
 * Builds the Better Auth instance. Better Auth owns the identity tables
 * (user/session/account/verification/twoFactor) through the Prisma adapter; application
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
    plugins: [twoFactor({ issuer: 'Laundy' })],
    session: {
      // The cookie's age. The hook below decides when the session itself ends,
      // and only input at the shop moves that.
      expiresIn: LONGEST_SESSION_HOURS * 60 * 60,
      disableSessionRefresh: true,
      additionalFields: {
        shopComputerId: { type: 'string', required: false, input: false },
        secondFactor: { type: 'boolean', required: false, input: false },
      },
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session, context) => {
            const { userId, createdAt } = session;

            // Confirming a set-up replaces a session by a copy. Only signing in
            // says where someone is, and starts the 12 hours.
            const shopComputerId =
              'shopComputerId' in session
                ? (session.shopComputerId as string | null)
                : context && (await findShopComputer(prisma, userId, context));

            const secondFactor = SECOND_FACTOR_PATHS.includes(
              context?.path ?? '',
            );

            return {
              data: {
                shopComputerId,
                secondFactor,
                expiresAt:
                  secondFactor && !shopComputerId
                    ? latestExpiry(createdAt)
                    : idleExpiry(createdAt),
              },
            };
          },
          /**
           * A reset may have ended the second factor after the code was
           * checked, but before this session existed for the reset to end. It
           * changes the person first, so waiting for that settles the order.
           */
          after: async ({ userId, token, secondFactor }, context) => {
            if (!secondFactor) {
              return;
            }

            const users: { twoFactorEnabled: boolean | null }[] =
              await prisma.$queryRaw`SELECT "twoFactorEnabled" FROM "user" WHERE id = ${userId} FOR SHARE`;

            if (!users[0]?.twoFactorEnabled) {
              await context?.context.internalAdapter.deleteSession(token);
            }
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (context) => {
        const { path, request } = context;
        const body = context.body as { trustDevice?: unknown } | undefined;

        const isOpen =
          OPEN_PATHS.includes(path) ||
          (!request && SERVER_ONLY_PATHS.includes(path));

        if (!isOpen) {
          throw new APIError('NOT_FOUND');
        }

        // It would let a browser skip the code for the next 30 days.
        if (body?.trustDevice) {
          throw new APIError('BAD_REQUEST');
        }

        // With a session, a code confirms a set-up instead, without a limit on
        // wrong ones. Our own endpoint for that checks who may do so.
        if (
          request &&
          SECOND_FACTOR_PATHS.includes(path) &&
          (await getSessionFromCtx(context))
        ) {
          throw new APIError('UNAUTHORIZED', {
            code: 'INVALID_TWO_FACTOR_COOKIE',
            message: 'Sign in with the password first',
          });
        }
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
