/**
 * Restores a backup into a new database on the server that BACKEND_DB_* names,
 * and compares every record:
 *   bun run --cwd apps/backend db:restore --from <file> --into laundy_restored
 * With --check it only finds out whether that works, and removes it again.
 * GnuPG needs the private half of the backup's key.
 */
import { parseArgs } from 'node:util';
import { restoreBackup } from './backup/restore-backup';
import {
  printShops,
  requireWholePath,
  runBackupCommand,
} from './backup/run-backup-command';

void runBackupCommand(async ({ connection, signal }) => {
  const { values } = parseArgs({
    options: {
      from: { type: 'string' },
      into: { type: 'string' },
      check: { type: 'boolean', default: false },
    },
  });

  if (!values.from || !values.into) {
    throw new Error(
      'Usage: db:restore --from <file> --into <new database> [--check]',
    );
  }

  const startedAt = Date.now();

  const { header, missingMigrations, otherLocale } = await restoreBackup({
    // Every server has this one. Laundy's own may be what was lost.
    connection: { ...connection, database: 'postgres' },
    file: requireWholePath(values.from),
    into: values.into,
    keep: !values.check,
    signal,
  });

  const seconds = Math.ceil((Date.now() - startedAt) / 1000);

  printShops(header);

  console.log(
    `Every record is the same as in the backup. It took ${seconds} seconds.`,
  );

  console.log(`Everything saved after ${header.takenAt} is missing.`);

  if (otherLocale) {
    console.log(
      `Names may be sorted differently: this database uses ${otherLocale}, and the old one used ${header.locale}.`,
    );
  }

  if (missingMigrations.length > 0) {
    console.log(
      `It is from an older version of Laundy. Run db:migrate:deploy on it first: ${missingMigrations.join(', ')}`,
    );
  }

  console.log(
    values.check
      ? `It was only a check, so ${values.into} was removed again.`
      : `The records are in ${values.into}. Laundy only starts on it after shop:begin-recovery.`,
  );
});
