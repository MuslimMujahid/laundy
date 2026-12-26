/**
 * Writes an encrypted backup of the database that BACKEND_DB_* names:
 *   bun run --cwd apps/backend db:backup --to /backups --key /etc/laundy/backup.pub
 * Photos of payments get a file each, in the directory `photos` beside it.
 * The key is the public half of a GnuPG key. See the README for making one.
 */
import path from 'node:path';
import { parseArgs } from 'node:util';
import { createBackup } from './backup/create-backup';
import { backUpPhotos } from './backup/photos';
import {
  printShops,
  requireWholePath,
  runBackupCommand,
} from './backup/run-backup-command';

void runBackupCommand(async ({ connection, storage, signal }) => {
  const { values } = parseArgs({
    options: { to: { type: 'string' }, key: { type: 'string' } },
  });

  if (!values.to || !values.key) {
    throw new Error(
      'Usage: db:backup --to <directory> --key <public key file>',
    );
  }

  const directory = requireWholePath(values.to);
  const publicKeyFile = requireWholePath(values.key);

  const { file, bytes, sha256, header, photos } = await createBackup({
    connection,
    directory,
    publicKeyFile,
    signal,
  });

  printShops(header);
  console.log(`Everything saved before ${header.takenAt} is in ${file}`);
  console.log(`${bytes} bytes, SHA-256 ${sha256}`);

  // After the records, which matter more if anything is wrong with a photo.
  const { copied, missing } = await backUpPhotos({
    photos,
    directory,
    publicKeyFile,
    storage,
    signal,
  });

  if (missing > 0) {
    throw new Error(
      `The records are safe, but ${missing} of ${photos.length} photos are missing or damaged in the object storage`,
    );
  }

  console.log(
    `All ${photos.length} photos of payments are in ${path.join(directory, 'photos')}, ${copied} of them new`,
  );
});
