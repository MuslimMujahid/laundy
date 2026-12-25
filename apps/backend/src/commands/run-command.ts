import type { INestApplicationContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import type { PasswordLink } from '../modules/staff/services';

/**
 * Runs a command of whoever runs Laundy, with the app's services but without
 * its web server. Only someone with access to the server can start one.
 */
export async function runCommand(
  work: (app: INestApplicationContext) => Promise<void>,
): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });

  try {
    await work(app);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await app.close();
  }
}

/** Prints the address where the person chooses a password. */
export function printPasswordLink(
  app: INestApplicationContext,
  { token, expiresAt }: PasswordLink,
): void {
  const origin = app.get(ConfigService).getOrThrow<string>('FRONTEND_URL');

  console.log('Open this link once to choose a password. Keep it private.');
  console.log(`${origin}/set-password#token=${token}`);
  console.log(`It works until ${expiresAt.toISOString()}.`);
}
