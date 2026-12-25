/**
 * Marks an account's latest session as being at the shop or remote. Sign in
 * first, run this, then reload the page:
 *   bun run --cwd apps/backend trial:mark-session counter-a@trial.example shop
 */
import { openTrialDatabase } from './trial-environment';
import { markSession } from './trial-shop';

async function markLatestSession(): Promise<void> {
  const { prisma } = openTrialDatabase();
  const [email, context] = process.argv.slice(2);

  try {
    if (!email || (context !== 'shop' && context !== 'remote')) {
      throw new Error('Usage: trial:mark-session <email> <shop|remote>');
    }

    const membership = await prisma.membership.findFirst({
      where: { user: { email } },
    });

    const session = await prisma.session.findFirst({
      where: { user: { email }, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });

    if (!membership || !session) {
      throw new Error(
        `${email} needs ${membership ? 'to sign in first' : 'a shop membership'}`,
      );
    }

    await markSession(prisma, session.id, membership, context);
    console.log(`The latest session of ${email} is now "${context}"`);
  } finally {
    await prisma.$disconnect();
  }
}

markLatestSession().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
