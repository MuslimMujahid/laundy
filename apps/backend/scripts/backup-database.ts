/**
 * Writes an encrypted backup of the database that BACKEND_DB_* names:
 *   bun run --cwd apps/backend db:backup --to /backups --key /etc/laundy/backup.pub
 * The key is the public half of a GnuPG key. See the README for making one.
 */
import { parseArgs } from 'node:util';
import { createBackup } from './backup/create-backup';
import {
  printShops,
  requireWholePath,
  runBackupCommand,
} from './backup/run-backup-command';

void runBackupCommand(async ({ connection, signal }) => {
  const { values } = parseArgs({
    options: { to: { type: 'string' }, key: { type: 'string' } },
  });

  if (!values.to || !values.key) {
    throw new Error(
      'Usage: db:backup --to <directory> --key <public key file>',
    );
  }

  const { file, bytes, sha256, header } = await createBackup({
    connection,
    directory: requireWholePath(values.to),
    publicKeyFile: requireWholePath(values.key),
    signal,
  });

  printShops(header);
  console.log(`Everything saved before ${header.takenAt} is in ${file}`);
  console.log(`${bytes} bytes, SHA-256 ${sha256}`);
});
