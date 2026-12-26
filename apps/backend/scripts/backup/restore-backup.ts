import { access, readdir } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { Client } from 'pg';
import type { PhotoRecord } from '../../src/database/entities';
import { RESTORE_MARK } from '../../src/shared/recovery';
import {
  quoteName,
  readLocale,
  readServerMajor,
  withClient,
  type DatabaseConnection,
} from './connection';
import type { BackupHeader } from './create-backup';
import { listPhotos } from './photos';
import { findDifferences, LEFT_OUT_TABLES, readTables } from './summary';
import {
  findPgTool,
  runTogether,
  start,
  stopOnAbort,
  type RunningTool,
} from './tools';

/** Relative to `apps/backend`, where every script runs. */
const MIGRATIONS = path.resolve('prisma/migrations');
/** PostgreSQL allows 63 characters, and the ending below needs some of them. */
const DATABASE_NAME = /^[a-z_][a-z0-9_]{0,51}$/;
/** Nobody can take a restore that was stopped for one that is finished. */
const UNFINISHED = '_unfinished';
/** Far more than a header needs. */
const LONGEST_HEADER_BYTES = 64 * 1024 * 1024;
const DUPLICATE_DATABASE = '42P04';

type RestoreBackupOptions = {
  /** Any database on the server, to create the new one from. */
  connection: DatabaseConnection;
  file: string;
  /** The database to create. It must not exist. */
  into: string;
  /** Whether to keep the new database, or only to find out if it works. */
  keep: boolean;
  signal?: AbortSignal;
};

type Comparison = {
  /** Changes to the database since that version of Laundy. */
  missingMigrations: string[];
  /** How the new database sorts text, if that differs. */
  otherLocale: string | null;
  /** What the payments name. */
  photos: PhotoRecord[];
};

export type RestoredBackup = Comparison & { header: BackupHeader };

/**
 * Restores a backup into a new database, and compares every table with what it
 * held at the time. Removes the new database again unless all are the same.
 * It only gets its name once it is marked, because it can't be used as it is.
 */
export async function restoreBackup({
  connection,
  file,
  into,
  keep,
  signal,
}: RestoreBackupOptions): Promise<RestoredBackup> {
  if (!DATABASE_NAME.test(into)) {
    throw new Error(
      'Name the new database with at most 52 small letters, digits and underscores',
    );
  }

  await access(file);

  const gpg = start(
    { command: 'gpg', args: ['--batch', '--quiet', '--decrypt', file] },
    {
      name: "The backup can't be read. It may be damaged, or for another key. gpg",
      // GnuPG finds the terminal to ask for a passphrase by its input.
      input: 'inherit',
    },
  );

  try {
    const { header, dump } = await stopOnAbort(readHeader(gpg), signal);

    const unfinished = `${into}${UNFINISHED}`;

    await withClient(connection, async (client) => {
      await requireNewName(client, into);
      await createDatabase(client, unfinished);
    });

    let comparison: Comparison;

    try {
      const target = { ...connection, database: unfinished };

      await fill(target, { header, dump, gpg, signal });

      comparison = await withClient(target, (client) =>
        compare(client, header),
      );

      if (keep) {
        await withClient(target, (client) => mark(client, header));
      }

      signal?.throwIfAborted();

      if (keep) {
        await withClient(connection, (client) =>
          client.query(
            `ALTER DATABASE ${quoteName(unfinished)} RENAME TO ${quoteName(into)}`,
          ),
        );
      }
    } catch (error) {
      await dropDatabase(connection, unfinished, error);

      throw error;
    }

    if (!keep) {
      await dropDatabase(connection, unfinished);
    }

    return { header, ...comparison };
  } finally {
    await gpg.stop();
  }
}

async function fill(
  target: DatabaseConnection,
  {
    header,
    dump,
    gpg,
    signal,
  }: {
    header: BackupHeader;
    dump: Readable;
    gpg: RunningTool;
    signal?: AbortSignal;
  },
): Promise<void> {
  const serverMajor = await withClient(target, readServerMajor);

  const pgRestore = await findPgTool(
    'pg_restore',
    Math.max(serverMajor, header.toolMajor),
    target,
  );

  const restore = await pgRestore.start([
    ...['--exit-on-error', '--single-transaction'],
    ...['--no-owner', '--no-privileges', `--dbname=${target.database}`],
  ]);

  restore.stdout.resume();

  await runTogether([gpg, restore], pipeline(dump, restore.stdin!), signal);
}

/** Splits the first line from the dump behind it. */
async function readHeader(
  gpg: RunningTool,
): Promise<{ header: BackupHeader; dump: Readable }> {
  const parts = (gpg.stdout as AsyncIterable<Buffer>)[Symbol.asyncIterator]();
  const line: Buffer[] = [];
  let length = 0;

  while (length < LONGEST_HEADER_BYTES) {
    const part = await parts.next();

    if (part.done) {
      // If it couldn't be opened, that is why there is no header.
      await gpg.ended;
      break;
    }

    const end = part.value.indexOf('\n');

    if (end !== -1) {
      line.push(part.value.subarray(0, end));

      return {
        header: parseHeader(Buffer.concat(line).toString('utf8')),
        dump: Readable.from(joinParts(part.value.subarray(end + 1), parts)),
      };
    }

    line.push(part.value);
    length += part.value.length;
  }

  throw new Error("This isn't a complete backup of Laundy");
}

async function* joinParts(
  first: Buffer,
  rest: AsyncIterator<Buffer>,
): AsyncGenerator<Buffer> {
  yield first;

  for (let part = await rest.next(); !part.done; part = await rest.next()) {
    yield part.value;
  }
}

function parseHeader(line: string): BackupHeader {
  let header: Partial<BackupHeader> | null = null;

  try {
    header = JSON.parse(line) as Partial<BackupHeader> | null;
  } catch {
    // Said below, without repeating what is in the file.
  }

  if (header?.format !== 1) {
    throw new Error("This isn't a backup that this version of Laundy can read");
  }

  return header as BackupHeader;
}

/** Before the long part, which would be for nothing. */
async function requireNewName(client: Client, name: string): Promise<void> {
  const { rowCount } = await client.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [name],
  );

  if (rowCount) {
    throw new Error(
      `The database ${name} exists. A backup is only restored into a new one`,
    );
  }
}

async function createDatabase(client: Client, name: string): Promise<void> {
  try {
    // Not from `template1`, which may have something in it already.
    await client.query(`CREATE DATABASE ${quoteName(name)} TEMPLATE template0`);
  } catch (error) {
    if ((error as { code?: string }).code === DUPLICATE_DATABASE) {
      throw new Error(
        `The database ${name} is from a restore that is still running, or that was stopped. If none is running, drop it yourself, because it holds customer data`,
        { cause: error },
      );
    }

    throw error;
  }
}

/** On a new connection, because losing the last one may be the reason. */
async function dropDatabase(
  connection: DatabaseConnection,
  name: string,
  reason?: unknown,
): Promise<void> {
  try {
    await withClient(connection, (client) =>
      client.query(`DROP DATABASE ${quoteName(name)} WITH (FORCE)`),
    );
  } catch (error) {
    throw new Error(
      [
        ...(reason instanceof Error ? [reason.message] : []),
        `The new database ${name} couldn't be removed. It holds customer data, so drop it yourself`,
      ].join('. '),
      { cause: error },
    );
  }
}

/** Laundy doesn't start on a marked database before its recovery has begun. */
async function mark(client: Client, { takenAt }: BackupHeader): Promise<void> {
  await client.query(RESTORE_MARK.create);
  await client.query(RESTORE_MARK.add, [takenAt]);
}

/** Fails unless everything is as it was. */
async function compare(
  client: Client,
  header: BackupHeader,
): Promise<Comparison> {
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');

  const differences = findDifferences(header.tables, await readTables(client));

  if (differences.length > 0) {
    throw new Error(
      `The restored records aren't those of the backup: ${differences.join(', ')}`,
    );
  }

  const { rows: leftOut } = await client.query<{ name: string }>(
    `SELECT tablename AS name FROM pg_tables
     WHERE schemaname = 'public' AND tablename = ANY($1)`,
    [LEFT_OUT_TABLES],
  );

  for (const { name } of leftOut) {
    const { rowCount } = await client.query(
      `SELECT 1 FROM public.${quoteName(name)} LIMIT 1`,
    );

    if (rowCount) {
      throw new Error(`The backup should have left out ${name}`);
    }
  }

  const { rows } = await client.query<{ name: string }>(
    `SELECT migration_name AS name FROM _prisma_migrations WHERE finished_at IS NOT NULL`,
  );

  const applied = new Set(rows.map(({ name }) => name));
  const entries = await readdir(MIGRATIONS, { withFileTypes: true });
  const locale = await readLocale(client);

  return {
    missingMigrations: entries
      .filter((entry) => entry.isDirectory() && !applied.has(entry.name))
      .map(({ name }) => name)
      .sort(),
    otherLocale: locale === header.locale ? null : locale,
    photos: await listPhotos(client),
  };
}
