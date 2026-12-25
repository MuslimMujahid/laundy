import { ConfigService } from '@nestjs/config';
import { validateEnvironment } from '../src/app.module';
import { PrismaService } from '../src/infra/prisma';

/**
 * Connects a trial script to the development database. Trial data and marked
 * sessions bypass real access rules, so they must never reach production.
 */
export function openTrialDatabase(): {
  config: ConfigService;
  prisma: PrismaService;
} {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Trial scripts must not run in production');
  }

  const config = new ConfigService(validateEnvironment(process.env));

  return { config, prisma: new PrismaService(config) };
}
