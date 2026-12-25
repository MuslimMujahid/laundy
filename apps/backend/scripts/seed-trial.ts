/**
 * Creates two trial providers with staff accounts, using synthetic data only:
 *   TRIAL_PASSWORD=... bun run --cwd apps/backend trial:seed
 */
import { createAuth } from '../src/infra/auth';
import type { StaffRole } from '../src/generated/prisma/client';
import { openTrialDatabase } from './trial-environment';
import { addMember, createAccount, createTrialShop } from './trial-shop';

const SHOPS: { name: string; staff: Record<string, StaffRole[]> }[] = [
  {
    name: 'Trial Laundry A',
    staff: {
      'counter-a': ['counter'],
      'processing-a': ['processing'],
      'combined-a': ['counter', 'processing'],
      'owner-a': ['owner'],
      'owner-counter-a': ['owner', 'counter'],
    },
  },
  { name: 'Trial Laundry B', staff: { 'counter-b': ['counter'] } },
];

async function seedTrial(): Promise<void> {
  const { config, prisma } = openTrialDatabase();
  const password = process.env.TRIAL_PASSWORD;

  try {
    if (!password) {
      throw new Error('Set TRIAL_PASSWORD to the password for trial accounts');
    }

    const existing = await prisma.shop.findFirst({
      where: { name: { in: SHOPS.map(({ name }) => name) } },
    });

    if (existing) {
      throw new Error(
        `${existing.name} already exists, so nothing was created`,
      );
    }

    const auth = createAuth(prisma, {
      secret: config.getOrThrow<string>('BACKEND_AUTH_SECRET'),
      baseURL: config.getOrThrow<string>('BACKEND_AUTH_URL'),
      trustedOrigins: [config.getOrThrow<string>('FRONTEND_URL')],
    });

    const context = await auth.$context;
    const passwordHash = await context.password.hash(password);

    for (const { name, staff } of SHOPS) {
      const trialShop = await createTrialShop(prisma, name);

      for (const [account, roles] of Object.entries(staff)) {
        const email = `${account}@trial.example`;

        const userId = await createAccount(
          prisma,
          auth,
          { name: account, email },
          passwordHash,
        );

        await addMember(prisma, trialShop, userId, roles);
        console.log(`${name}: ${email} (${roles.join(', ')})`);
      }
    }
  } finally {
    await prisma.$disconnect();
  }
}

seedTrial().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
