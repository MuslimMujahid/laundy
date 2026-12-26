import { newDatabaseName, OWN_DATABASE } from './own-database';
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  withClient,
  type DatabaseConnection,
} from '../scripts/backup/connection';
import {
  createBackup,
  type BackupHeader,
  type CreatedBackup,
} from '../scripts/backup/create-backup';
import { restoreBackup } from '../scripts/backup/restore-backup';
import { exampleOrder, useShopApp, type TicketBody } from './shop-fixtures';
import { ticketSteps } from './ticket-steps';

function connectionTo(database: string): DatabaseConnection {
  return {
    host: process.env.BACKEND_DB_HOST ?? '',
    port: Number(process.env.BACKEND_DB_PORT),
    user: process.env.BACKEND_DB_USER ?? '',
    password: process.env.BACKEND_DB_PASSWORD ?? '',
    database,
  };
}

/**
 * Jest gives a test its own copy of the environment, and other programs only
 * get it if it is passed on. Without a keyring of its own, GnuPG would put the
 * test's keys into the one of whoever runs the tests.
 */
function gpg(args: string[], input?: Buffer): Buffer {
  const { GNUPGHOME } = process.env;

  if (!GNUPGHOME) {
    throw new Error('The test has no keyring of its own');
  }

  return execFileSync('gpg', ['--batch', '--quiet', ...args], {
    env: { ...process.env, GNUPGHOME },
    input,
    stdio: ['pipe', 'pipe', 'ignore'],
    maxBuffer: 100_000_000,
    timeout: 20_000,
  });
}

/** Makes a key pair, and returns the file with its public half. */
async function createKey(directory: string, name: string): Promise<string> {
  const email = `${name}@example.com`;

  gpg(['--passphrase', '', '--quick-gen-key', email, 'default', 'default']);

  const file = path.join(directory, `${name}.pub`);

  await writeFile(file, gpg(['--armor', '--export', email]));

  return file;
}

describe('Backup and restore (e2e)', () => {
  let directory: string;
  let publicKeyFile: string;

  beforeAll(async () => {
    execFileSync('node_modules/.bin/prisma', ['migrate', 'deploy'], {
      env: process.env,
      stdio: 'ignore',
    });

    directory = await mkdtemp(path.join(tmpdir(), 'laundy-'));
    process.env.GNUPGHOME = await mkdtemp(path.join(tmpdir(), 'gpg-'));
    publicKeyFile = await createKey(directory, 'operator');
  }, 60_000);

  const context = useShopApp();
  const { setUp, openShop, collect } = ticketSteps(context);

  afterAll(async () => {
    execFileSync('gpgconf', ['--kill', 'all'], { env: process.env });

    await rm(process.env.GNUPGHOME ?? '', { recursive: true, force: true });
    await rm(directory, { recursive: true, force: true });

    await withClient(connectionTo('postgres'), (client) =>
      client.query(`DROP DATABASE ${OWN_DATABASE} WITH (FORCE)`),
    );
  });

  const back = (connection = connectionTo(OWN_DATABASE)) =>
    createBackup({ connection, directory, publicKeyFile });

  const restore = (file: string, into: string, keep = false) =>
    restoreBackup({ connection: connectionTo('postgres'), file, into, keep });

  async function exists(database: string): Promise<boolean> {
    const { rowCount } = await withClient(connectionTo('postgres'), (client) =>
      client.query('SELECT 1 FROM pg_database WHERE datname = $1', [database]),
    );

    return rowCount === 1;
  }

  /** Restores a backup, and removes the new database after looking at it. */
  async function lookInto<T>(
    file: string,
    look: (query: (sql: string) => Promise<unknown[]>) => Promise<T>,
  ): Promise<T> {
    const into = newDatabaseName('restore');

    await restore(file, into, true);

    try {
      return await withClient(connectionTo(into), (client) =>
        look(async (sql) => (await client.query<object>(sql)).rows),
      );
    } finally {
      await withClient(connectionTo('postgres'), (client) =>
        client.query(`DROP DATABASE ${into} WITH (FORCE)`),
      );
    }
  }

  /** Writes the same backup again, after changing what is in it. */
  async function forge(
    { file }: CreatedBackup,
    change: (header: BackupHeader) => void,
  ): Promise<string> {
    const content = gpg(['--decrypt', file]);
    const end = content.indexOf('\n');

    const header = JSON.parse(
      content.subarray(0, end).toString('utf8'),
    ) as BackupHeader;

    change(header);

    const forged = path.join(directory, `${randomUUID()}.gpg`);

    await writeFile(
      forged,
      gpg(
        [
          ...['--trust-model', 'always', '--recipient-file', publicKeyFile],
          '--encrypt',
        ],
        Buffer.concat([
          Buffer.from(JSON.stringify(header)),
          content.subarray(end),
        ]),
      ),
    );

    return forged;
  }

  it('A1: brings every record back', async () => {
    const opened = await openShop();
    const { shop, staff } = opened;

    const { ticket: collected } = await setUp({}, opened);

    await collect(staff, collected).expect(200);
    await setUp({ unfinished: ['Bed Cover'] }, opened);
    const { ticket: held } = await setUp({ isPaid: false }, opened);
    const corrected = await context.save(staff, exampleOrder(shop));
    const cancelled = await context.save(staff, exampleOrder(shop));

    const owner = await context.signInStaff(
      shop,
      ['owner'],
      'shop with a code',
    );

    await owner.browser
      .post(`/tickets/${corrected.id}/correction`)
      .send({
        actionId: randomUUID(),
        membershipId: owner.membership.id,
        expectedRevision: corrected.revision,
        reason: 'Weighed again',
        customerName: corrected.customerName,
        customerPhone: corrected.customerPhone,
        promisedAt: corrected.promisedAt,
        lines: corrected.lines.map(({ id, label, quantity }) => ({
          lineId: id,
          quantity: label === 'Cuci Setrika' ? 400 : quantity,
        })),
      })
      .expect(200);

    await owner.browser
      .post(`/tickets/${cancelled.id}/cancellation`)
      .send({
        actionId: randomUUID(),
        membershipId: owner.membership.id,
        expectedRevision: cancelled.revision,
        reason: 'Changed their mind',
      })
      .expect(200);

    await staff.browser
      .post(`/tickets/${held.id}/holds`)
      .send({
        actionId: randomUUID(),
        membershipId: staff.membership.id,
        kind: 'dispute',
        reason: 'Says a shirt is missing',
      })
      .expect(200);

    const { header, file } = await back();

    expect(header.shops?.find(({ id }) => id === shop.shop.id)).toEqual({
      id: shop.shop.id,
      name: shop.shop.name,
      nextTicketNumber: 6,
      tickets: 5,
      ticketTotalIdr: 277_000,
      payments: 2,
      paidIdr: 108_000,
      collections: 1,
      cancellations: 1,
      openHolds: 1,
      actions: 11,
    });

    const sql = `SELECT ticket.*, action."createdAt" AS "savedAt"
      FROM ticket JOIN action USING ("shopId", "actionId") ORDER BY reference`;

    const before = await withClient(connectionTo(OWN_DATABASE), (client) =>
      client.query<object>(sql),
    );

    await expect(lookInto(file, (query) => query(sql))).resolves.toEqual(
      before.rows,
    );
  });

  it('A2: can only be read with the key', async () => {
    const { shop, staff } = await openShop();

    const { reference } = await context.save(staff, {
      ...exampleOrder(shop),
      customerName: 'Raden Ayu Kartini',
    });

    const { file } = await back();
    const content = await readFile(file);

    for (const text of ['Kartini', reference, '@example.com', shop.shop.name]) {
      expect(content.includes(text)).toBe(false);
    }

    const { GNUPGHOME } = process.env;
    const stranger = await mkdtemp(path.join(tmpdir(), 'gpg-'));
    const into = newDatabaseName('restore');

    process.env.GNUPGHOME = stranger;

    try {
      await expect(restore(file, into)).rejects.toThrow(
        /can't be read.*secret key/i,
      );
    } finally {
      process.env.GNUPGHOME = GNUPGHOME;
      await rm(stranger, { recursive: true, force: true });
    }

    await expect(exists(into)).resolves.toBe(false);
  });

  it('A3: signs nobody in and has no password link', async () => {
    const { staff } = await openShop();

    await context.prisma.verification.create({
      data: {
        id: randomUUID(),
        identifier: `reset-password:${randomUUID()}`,
        value: staff.membership.userId,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });

    const { file } = await back();

    await expect(
      lookInto(file, (query) =>
        query(`SELECT (SELECT count(*)::int FROM session) AS sessions,
          (SELECT count(*)::int FROM verification) AS links,
          (SELECT count(*) > 0 FROM account) AS "hasAccounts"`),
      ),
    ).resolves.toEqual([{ sessions: 0, links: 0, hasAccounts: true }]);
  });

  it('A4: is from one moment while staff keep saving', async () => {
    const { shop, staff } = await openShop();
    const saved: TicketBody[] = [];
    let isRunning = true;

    const keepSaving = async () => {
      while (isRunning) {
        saved.push(await context.save(staff, exampleOrder(shop)));
      }
    };

    const saving = keepSaving();

    const { header, file } = await back().finally(() => {
      isRunning = false;
    });

    await saving;

    // Fails if anything from after the snapshot is in it.
    await restore(file, newDatabaseName('restore'));

    const summary = header.shops?.find(({ id }) => id === shop.shop.id);

    expect(summary?.tickets).toBeLessThan(saved.length);
    expect(summary?.actions).toBe(summary?.tickets);
  });

  it('A5: refuses a damaged file, and one for another key', async () => {
    await openShop();
    const { file } = await back();
    const content = await readFile(file);
    const middle = Math.floor(content.length / 2);
    const damaged = Buffer.from(content);

    damaged[middle] = (damaged[middle] ?? 0) ^ 0xff;

    const otherKey = await createKey(directory, 'someone-else');

    const { file: forAnother } = await createBackup({
      connection: connectionTo(OWN_DATABASE),
      directory,
      publicKeyFile: otherKey,
    });

    gpg(['--yes', '--delete-secret-keys', readFingerprint('someone-else')]);

    const cantBeRead = "The backup can't be read. It may be damaged";

    const files = {
      damaged: path.join(directory, 'damaged'),
      short: path.join(directory, 'short'),
      'very short': path.join(directory, 'very-short'),
      'not a backup': publicKeyFile,
      'another key': forAnother,
    };

    await writeFile(files.damaged, damaged);
    await writeFile(files.short, content.subarray(0, middle));
    await writeFile(files['very short'], content.subarray(0, 700));

    for (const each of Object.values(files)) {
      const into = newDatabaseName('restore');

      await expect(restore(each, into)).rejects.toThrow(cantBeRead);
      await expect(exists(into)).resolves.toBe(false);
    }
  });

  it('A6: refuses records that differ from the summary', async () => {
    const { shop, staff } = await openShop();

    await context.save(staff, exampleOrder(shop));

    const backup = await back();

    const forged = {
      [`ticket (${backup.header.tables.ticket?.rows} rows instead of 99)`]:
        await forge(backup, ({ tables }) => {
          tables.ticket = { rows: 99, fingerprint: '' };
        }),
      'payment (different content)': await forge(backup, ({ tables }) => {
        tables.payment = {
          rows: tables.payment?.rows ?? 0,
          fingerprint: 'changed',
        };
      }),
      'refund (only in the backup)': await forge(backup, ({ tables }) => {
        tables.refund = { rows: 1, fingerprint: '' };
      }),
    };

    for (const [difference, file] of Object.entries(forged)) {
      const into = newDatabaseName('restore');

      await expect(restore(file, into, true)).rejects.toThrow(
        `The restored records aren't those of the backup: ${difference}`,
      );

      await expect(exists(into)).resolves.toBe(false);
    }
  });

  it('A7: never touches a database that exists', async () => {
    const { file } = await back();

    const readTickets = () =>
      context.prisma.ticket.findMany({ orderBy: { id: 'asc' } });

    const before = await readTickets();

    await expect(restore(file, OWN_DATABASE)).rejects.toThrow(
      `The database ${OWN_DATABASE} exists`,
    );

    await expect(readTickets()).resolves.toEqual(before);

    await expect(restore(file, 'x"; DROP DATABASE y; --')).rejects.toThrow(
      'Name the new database with small letters',
    );
  });

  it('A8: leaves no finished file after a failure', async () => {
    const files = await readdir(directory);
    const wrongKey = path.join(directory, files[0] ?? '');
    const controller = new AbortController();

    await expect(
      createBackup({
        connection: connectionTo(OWN_DATABASE),
        directory,
        publicKeyFile: `${wrongKey}-missing`,
      }),
    ).rejects.toThrow('gpg failed: ');

    await expect(back(connectionTo('no_such_database'))).rejects.toThrow();

    const stopped = createBackup({
      connection: connectionTo(OWN_DATABASE),
      directory,
      publicKeyFile,
      signal: controller.signal,
    });

    controller.abort();
    await expect(stopped).rejects.toThrow();

    // Not even an unfinished one.
    await expect(readdir(directory)).resolves.toEqual(files);
  });

  it('A9, A10: checks a backup without keeping anything', async () => {
    const before = Date.now();
    const { file } = await back();
    const into = newDatabaseName('restore');
    const { header, missingMigrations } = await restore(file, into);

    expect(Date.parse(header.takenAt)).toBeGreaterThanOrEqual(before);
    expect(Date.parse(header.takenAt)).toBeLessThanOrEqual(Date.now());
    expect(header.shops).not.toEqual([]);
    expect(header.shops).not.toBeNull();
    expect(missingMigrations).toEqual([]);
    await expect(exists(into)).resolves.toBe(false);
  });

  it('gives up on a table that is being changed', async () => {
    const files = await readdir(directory);

    await withClient(connectionTo(OWN_DATABASE), async (client) => {
      await client.query('BEGIN');
      await client.query('LOCK TABLE ticket IN ACCESS EXCLUSIVE MODE');
      await expect(back()).rejects.toThrow('lock timeout');
      await client.query('ROLLBACK');
    });

    await expect(readdir(directory)).resolves.toEqual(files);
  });

  it('works before a migration, when the tables are from an older version', async () => {
    const older = newDatabaseName('older');

    await withClient(connectionTo('postgres'), (client) =>
      client.query(`CREATE DATABASE ${older}`),
    );

    try {
      await withClient(connectionTo(older), (client) =>
        client.query(`
          CREATE TABLE _prisma_migrations (migration_name text, finished_at timestamptz);
          INSERT INTO _prisma_migrations VALUES ('20260723044627_init', now());
          CREATE TABLE shop (id int, name text);
          INSERT INTO shop VALUES (1, 'Before');
        `),
      );

      const { file, header } = await back(connectionTo(older));

      expect(header.shops).toBeNull();

      const { missingMigrations } = await restore(
        file,
        newDatabaseName('restore'),
      );

      expect(missingMigrations).toContain('20261225130046_add_ticket_intake');
      expect(missingMigrations).not.toContain('20260723044627_init');
    } finally {
      await withClient(connectionTo('postgres'), (client) =>
        client.query(`DROP DATABASE ${older} WITH (FORCE)`),
      );
    }
  });

  describe('the commands', () => {
    let programs: string;

    // More than fits in the buffers between two programs, so that one of them
    // waits when nobody reads its output.
    beforeAll(async () => {
      programs = await mkdtemp(path.join(directory, 'programs-'));

      await withClient(connectionTo(OWN_DATABASE), (client) =>
        client.query(`INSERT INTO provider (id, name)
          SELECT gen_random_uuid(), (
            SELECT string_agg(md5(random()::text || row || part), '')
            FROM generate_series(1, 40) part
          ) FROM generate_series(1, 5000) row`),
      );
    });

    /** Puts a program in front of the real one. */
    async function replaceProgram(name: string, script: string) {
      await writeFile(
        path.join(programs, name),
        `#!/bin/sh\nif [ "$1" = --version ]; then echo "${name} (PostgreSQL) 18.0"; exit; fi\n${script}\n`,
        { mode: 0o755 },
      );
    }

    afterEach(async () => {
      for (const name of await readdir(programs)) {
        await rm(path.join(programs, name));
      }
    });

    /** Runs a command as an operator does, and says how it ended. */
    function run(command: string, args: string[]) {
      const child = spawn('bun', ['run', '--silent', command, ...args], {
        env: { ...process.env, PATH: `${programs}:${process.env.PATH}` },
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: true,
      });

      let output = '';

      const addOutput = (text: Buffer) => {
        output += text.toString('utf8');
      };

      child.stdout.on('data', addOutput);
      child.stderr.on('data', addOutput);

      const ended = new Promise<{ code: number | null; output: string }>(
        (resolve) => {
          child.on('close', (code) => resolve({ code, output }));
        },
      );

      /** Ctrl+C reaches every program in the terminal at once. */
      const interrupt = () => process.kill(-(child.pid ?? 0), 'SIGINT');

      return { ended, interrupt };
    }

    const runRestore = (file: string, into: string, ...options: string[]) =>
      run('db:restore', ['--from', file, '--into', into, ...options]);

    const runBackup = () =>
      run('db:backup', ['--to', directory, '--key', publicKeyFile]);

    it('A9, A10: report what is in a backup and what is missing', async () => {
      const { shop } = await openShop();
      const made = await runBackup().ended;

      expect(made).toMatchObject({ code: 0 });
      expect(made.output).toContain(`${shop.shop.name}: 0 tickets (Rp0)`);

      const [, takenAt, file = ''] =
        /Everything saved before (\S+) is in (\S+)/.exec(made.output) ?? [];

      const content = await readFile(file);

      expect(made.output).toContain(
        createHash('sha256').update(content).digest('hex'),
      );

      const into = newDatabaseName('restore');
      const checked = await runRestore(file, into, '--check').ended;

      expect(checked).toMatchObject({ code: 0 });
      expect(checked.output).toContain(`${shop.shop.name}: 0 tickets (Rp0)`);
      expect(checked.output).toContain(`saved after ${takenAt} is missing`);
      expect(checked.output).not.toContain('older version');
      await expect(exists(into)).resolves.toBe(false);
    });

    it('fail on a big file with something else in it', async () => {
      const backup = await back();

      const file = await forge(backup, (header) => {
        Object.assign(header, { format: 2 });
      });

      const into = newDatabaseName('restore');

      await expect(runRestore(file, into).ended).resolves.toEqual({
        code: 1,
        output: "This isn't a backup that this version of Laundy can read\n",
      });

      await expect(exists(into)).resolves.toBe(false);
    });

    it('say why when PostgreSQL stops in the middle', async () => {
      const { file } = await back();
      const into = newDatabaseName('restore');

      await replaceProgram(
        'pg_restore',
        `head -c 1000 > /dev/null
         echo 'pg_restore: error: no space left' >&2
         echo 'DETAIL: Key (name)=(Ibu Sari)' >&2
         echo 'pg_restore: detail: Key (name)=(Ibu Sari)' >&2
         exit 1`,
      );

      await expect(runRestore(file, into).ended).resolves.toEqual({
        code: 1,
        output: 'pg_restore failed: no space left\n',
      });

      await expect(exists(into)).resolves.toBe(false);

      const files = await readdir(directory);

      await replaceProgram(
        'pg_dump',
        `head -c 3000000 /dev/zero
         echo 'pg_dump: error: connection lost' >&2
         exit 1`,
      );

      await expect(runBackup().ended).resolves.toEqual({
        code: 1,
        output: 'pg_dump failed: connection lost\n',
      });

      await expect(readdir(directory)).resolves.toEqual(files);
    });

    it('leave nothing after Ctrl+C', async () => {
      const { file } = await back();
      const files = await readdir(directory);
      const into = newDatabaseName('restore');
      const isStarted = path.join(programs, 'started');

      const waitForStart = async () => {
        while (!(await readdir(programs)).includes('started')) {
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
      };

      await replaceProgram(
        'pg_restore',
        `head -c 1000 > /dev/null; touch ${isStarted}; exec sleep 60`,
      );

      const restoring = runRestore(file, into);

      await waitForStart();
      await expect(exists(into)).resolves.toBe(true);
      restoring.interrupt();
      restoring.interrupt();

      const restored = await restoring.ended;

      // `bun run` may also end by the signal itself, and then has no code.
      expect(restored.code).not.toBe(0);
      expect(restored.output).toBe('Stopped\n');

      await expect(exists(into)).resolves.toBe(false);
      await rm(isStarted);

      await replaceProgram(
        'pg_dump',
        `head -c 3000000 /dev/zero; touch ${isStarted}; exec sleep 60`,
      );

      const backingUp = runBackup();

      await waitForStart();
      expect(await readdir(directory)).toHaveLength(files.length + 1);
      backingUp.interrupt();
      const { code, output } = await backingUp.ended;

      expect(code).not.toBe(0);
      expect(output).toBe('Stopped\n');
      await expect(readdir(directory)).resolves.toEqual(files);
    });
  });
});

function readFingerprint(name: string): string {
  const keys = gpg([
    ...['--with-colons', '--list-keys', `${name}@example.com`],
  ]).toString('utf8');

  return /^fpr:+([0-9A-F]+):/m.exec(keys)?.[1] ?? '';
}
