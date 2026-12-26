import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { chmod, open, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { Client } from 'pg';
import type { PhotoRecord } from '../../src/database/entities';
import {
  readLocale,
  readServerMajor,
  withClient,
  type DatabaseConnection,
} from './connection';
import { listPhotos } from './photos';
import {
  LEFT_OUT_TABLES,
  readShops,
  readTables,
  type ShopSummary,
  type TableSummaries,
} from './summary';
import { findPgTool, runTogether, start } from './tools';

/**
 * How long a backup waits for a migration to finish. Everyone else who needs
 * the same table waits behind the backup, so it has to give up soon.
 */
const LOCK_TIMEOUT = '10s';

/** The first line of a decrypted backup. The rest is PostgreSQL's own dump. */
export type BackupHeader = {
  format: 1;
  /** Everything that was saved before this is in the backup. */
  takenAt: string;
  /** Older versions of PostgreSQL's tools can't read the dump. */
  toolMajor: number;
  /** What decides how names are sorted. */
  locale: string;
  tables: TableSummaries;
  /** Null if the database was from another version of Laundy. */
  shops: ShopSummary[] | null;
};

type CreateBackupOptions = {
  connection: DatabaseConnection;
  /** Where to put the file. It must exist. */
  directory: string;
  /** The public half of the key that opens the backup. */
  publicKeyFile: string;
  signal?: AbortSignal;
};

export type CreatedBackup = {
  file: string;
  bytes: number;
  sha256: string;
  header: BackupHeader;
  /** What the payments in it name. They aren't in the file. */
  photos: PhotoRecord[];
};

/** Writes an encrypted backup of one moment, while everyone keeps working. */
export function createBackup({
  connection,
  directory,
  publicKeyFile,
  signal,
}: CreateBackupOptions): Promise<CreatedBackup> {
  return withClient(connection, async (client) => {
    const pgDump = await findPgTool(
      'pg_dump',
      await readServerMajor(client),
      connection,
    );

    // Stays open until the end, because `pg_dump` reads the same snapshot.
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await client.query(`SET LOCAL lock_timeout = '${LOCK_TIMEOUT}'`);

    const { snapshot, takenAt } = await openSnapshot(client);

    const header: BackupHeader = {
      format: 1,
      takenAt,
      toolMajor: pgDump.major,
      locale: await readLocale(client),
      tables: await readTables(client),
      shops: await readShops(client),
    };

    const photos = await listPhotos(client);

    signal?.throwIfAborted();

    const name = `laundy-${takenAt.replaceAll(/[:.]/g, '-')}.backup.gpg`;
    const file = path.join(directory, name);
    const unfinished = path.join(directory, `.${name}.unfinished`);

    try {
      const dump = await pgDump.start([
        ...['--format=custom', '--no-owner', '--no-privileges'],
        ...[`--snapshot=${snapshot}`, `--lock-wait-timeout=${LOCK_TIMEOUT}`],
        ...LEFT_OUT_TABLES.map(
          (table) => `--exclude-table-data=public.${table}`,
        ),
      ]);

      const gpg = start({
        command: 'gpg',
        args: [
          ...['--batch', '--yes', '--quiet', '--trust-model', 'always'],
          // The dump is compressed already.
          ...['--compress-algo', 'none'],
          ...['--recipient-file', publicKeyFile],
          ...['--output', unfinished, '--encrypt'],
        ],
      });

      dump.stdin?.end();
      gpg.stdin?.write(`${JSON.stringify(header)}\n`);

      await runTogether([dump, gpg], pipeline(dump.stdout, gpg.stdin!), signal);

      await chmod(unfinished, 0o600);
      const sha256 = await hashFile(unfinished);
      const { size: bytes } = await stat(unfinished);

      // Otherwise a power cut could leave a finished name on half a file.
      await syncToDisk(unfinished);
      signal?.throwIfAborted();
      await rename(unfinished, file);
      await syncToDisk(directory);

      return { file, bytes, sha256, header, photos };
    } finally {
      await rm(unfinished, { force: true });
    }
  });
}

async function openSnapshot(client: Client) {
  const { rows } = await client.query<{ snapshot: string; takenAt: Date }>(
    // `now()` is when the transaction began, so just before the snapshot.
    `SELECT pg_export_snapshot() AS snapshot, now() AS "takenAt"`,
  );

  const [row] = rows;

  if (!row) {
    throw new Error('PostgreSQL gave no snapshot');
  }

  return { snapshot: row.snapshot, takenAt: row.takenAt.toISOString() };
}

async function hashFile(file: string): Promise<string> {
  const hash = createHash('sha256');

  await pipeline(createReadStream(file), hash);

  return hash.digest('hex');
}

async function syncToDisk(fileOrDirectory: string): Promise<void> {
  const handle = await open(fileOrDirectory);

  try {
    await handle.sync();
  } finally {
    await handle.close();
  }
}
