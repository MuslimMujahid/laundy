/**
 * Restores a backup into a new database on the server that BACKEND_DB_* names,
 * and compares every record:
 *   bun run --cwd apps/backend db:restore --from <file> --into laundy_restored
 * Photos of payments go back into the object storage that BACKEND_S3_* names.
 * With --check it only finds out whether that works, and removes it again.
 * GnuPG needs the private half of the backup's key.
 */
import path from 'node:path';
import { parseArgs } from 'node:util';
import { restorePhotos } from './backup/photos';
import { restoreBackup } from './backup/restore-backup';
import {
  printShops,
  requireWholePath,
  runBackupCommand,
} from './backup/run-backup-command';

void runBackupCommand(async ({ connection, storage, signal }) => {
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
  const file = requireWholePath(values.from);

  if (!values.check) {
    // Fails now if the storage can't be reached, and not after an hour.
    await storage.read('photos/none');
  }

  const restored = await restoreBackup({
    // Every server has this one. Laundy's own may be what was lost.
    connection: { ...connection, database: 'postgres' },
    file,
    into: values.into,
    keep: !values.check,
    signal,
  });

  const { header, missingMigrations, otherLocale, photos } = restored;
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

  const { found, missing } = await restorePhotos({
    photos,
    directory: path.dirname(file),
    storage: values.check ? null : storage,
    signal,
  });

  if (photos.length > 0) {
    console.log(
      `${found} of ${photos.length} photos of payments ${values.check ? 'can be read' : 'are in the object storage'}.`,
    );
  }

  console.log(
    values.check
      ? `It was only a check, so ${values.into} was removed again.`
      : `The records are in ${values.into}. Laundy only starts on it after shop:begin-recovery.`,
  );

  if (missing > 0) {
    throw new Error(
      `${missing} photos are missing or damaged. Their payments are complete without them`,
    );
  }
});
