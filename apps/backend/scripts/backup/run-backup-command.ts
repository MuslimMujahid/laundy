import path from 'node:path';
import { ConfigService } from '@nestjs/config';
import { validateEnvironment } from '../../src/app.module';
import { StorageService } from '../../src/infra/storage';
import type { DatabaseConnection } from './connection';
import type { BackupHeader } from './create-backup';

type CommandContext = {
  /** The server and database that `BACKEND_DB_*` names. */
  connection: DatabaseConnection;
  /** Stops the work when the operator presses Ctrl+C, so it can clean up. */
  signal: AbortSignal;
  /** The object storage that `BACKEND_S3_*` names. */
  storage: StorageService;
};

const STOP_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const;

export async function runBackupCommand(
  work: (context: CommandContext) => Promise<void>,
): Promise<void> {
  const controller = new AbortController();
  const stop = () => controller.abort(new Error('Stopped'));

  // Success has to be reached. Whatever ends this early isn't one.
  process.exitCode = 1;

  // Each stays on until the end, because `bun run` sends a second Ctrl+C right
  // after the first, which would end this while it cleans up.
  for (const signal of STOP_SIGNALS) {
    process.on(signal, stop);
  }

  let storage: StorageService | undefined;

  try {
    const config = new ConfigService(validateEnvironment(process.env));

    storage = new StorageService(config);

    await work({
      storage,
      connection: {
        host: config.getOrThrow<string>('BACKEND_DB_HOST'),
        port: config.getOrThrow<number>('BACKEND_DB_PORT'),
        user: config.getOrThrow<string>('BACKEND_DB_USER'),
        password: config.getOrThrow<string>('BACKEND_DB_PASSWORD'),
        database: config.getOrThrow<string>('BACKEND_DB_NAME'),
      },
      signal: controller.signal,
    });

    process.exitCode = 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
  } finally {
    storage?.onModuleDestroy();

    for (const signal of STOP_SIGNALS) {
      process.off(signal, stop);
    }
  }
}

/** `bun run --cwd` hides where the operator was, so a short path is a guess. */
export function requireWholePath(value: string): string {
  if (!path.isAbsolute(value)) {
    throw new Error(`Give the whole path, starting with /, for ${value}`);
  }

  return value;
}

const rupiah = (amount: number) => `Rp${amount.toLocaleString('en-US')}`;

/** The counts and totals of each shop, without any customer. */
export function printShops({ shops }: BackupHeader): void {
  if (!shops) {
    console.log(
      'No counts for each shop, because the database was from another version of Laundy.',
    );

    return;
  }

  for (const shop of shops) {
    console.log(
      `${shop.name}: ${shop.tickets} tickets (${rupiah(shop.ticketTotalIdr)}), ` +
        `${shop.payments} payments (${rupiah(shop.paidIdr)}), ` +
        `${shop.collections} collected, ${shop.cancellations} cancelled, ` +
        `${shop.openHolds} open holds, ${shop.actions} actions, ` +
        `next ticket number ${shop.nextTicketNumber}`,
    );
  }
}
