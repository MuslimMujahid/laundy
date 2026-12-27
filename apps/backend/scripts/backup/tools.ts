import { spawn, type StdioOptions } from 'node:child_process';
import type { Readable, Writable } from 'node:stream';
import { setTimeout as delay } from 'node:timers/promises';
import type { DatabaseConnection } from './connection';

type ToolCommand = {
  command: string;
  args: string[];
  env?: NodeJS.ProcessEnv;
};

/** A program that is running, and how it ends. */
export type RunningTool = {
  stdin: Writable | null;
  stdout: Readable;
  /** Fails with the program's own reason, unless it succeeds. */
  ended: Promise<void>;
  /** Ends it if it still runs, and leaves nothing of it behind. */
  stop: () => Promise<void>;
};

/** How long a program gets to end by itself. */
const PATIENCE_MS = 5000;

/**
 * Waits for a program, but not for ever. The timer has to keep this program
 * running: with nothing else to wait for it would end here, without a word and
 * without removing a half restored database.
 */
async function waitPatiently(work: Promise<unknown>): Promise<void> {
  const timer = new AbortController();

  await Promise.race([
    work,
    delay(PATIENCE_MS, undefined, { signal: timer.signal }).catch(
      () => undefined,
    ),
  ]).finally(() => timer.abort());
}

/**
 * PostgreSQL's errors go on with the row that caused them, and Laundy's rows
 * have names and phone numbers. Only the first line of an error is repeated.
 */
const REASON = /^(pg_dump|pg_restore|gpg|docker): (error: |fatal: )?(.+)$/;

function readReason(name: string, stderr: string): string {
  const reasons = stderr
    .split('\n')
    .map((line) => REASON.exec(line.trim()))
    .filter((match) => match !== null)
    // For `pg_dump` and `pg_restore`, other lines are warnings or details.
    .filter(([, tool, isError]) => !tool?.startsWith('pg_') || isError)
    .map(([, , , reason]) => reason);

  return `${name} failed: ${reasons.length > 0 ? reasons.join('; ') : 'it gave no reason'}`;
}

type StartOptions = {
  /** What to call it when it fails. */
  name?: string;
  /** Whether it reads from this program, or from the operator's terminal. */
  input?: 'pipe' | 'inherit';
  cleanUp?: () => Promise<void>;
};

export function start(
  { command, args, env }: ToolCommand,
  { name = command, input = 'pipe', cleanUp }: StartOptions = {},
): RunningTool {
  const stdio: StdioOptions = [input, 'pipe', 'pipe'];

  const child = spawn(command, args, {
    env: { ...process.env, ...env },
    stdio,
    // Ctrl+C in a terminal goes to a whole group of programs at once. This one
    // decides itself in which order they stop.
    detached: input === 'pipe',
  });

  let stderr = '';

  child.stderr?.setEncoding('utf8').on('data', (text: string) => {
    stderr += text;
  });

  // Whatever writes to it notices too, and `ended` has the reason.
  child.stdin?.on('error', () => undefined);

  const ended = new Promise<void>((resolve, reject) => {
    child.on('error', (error) => {
      // Otherwise it runs, and `close` follows.
      if (child.pid === undefined) {
        reject(new Error(`${command} can't be started`, { cause: error }));
      }
    });

    child.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(readReason(name, stderr)));
      }
    });
  });

  // Whoever started it waits for this later. Until then it isn't unhandled.
  ended.catch(() => undefined);

  if (!child.stdout) {
    throw new Error(`${name} has no output`);
  }

  return {
    stdin: child.stdin,
    stdout: child.stdout,
    ended,
    stop: async () => {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill();
      }

      // Otherwise it may wait for someone to read what it has written. Even
      // once it has ended, it isn't closed before that.
      child.stdout?.destroy();

      await cleanUp?.();

      await waitPatiently(Promise.allSettled([ended]));

      child.kill('SIGKILL');
    },
  };
}

/** Waits until all have ended. Otherwise ends them and says what went wrong. */
export async function runTogether(
  tools: RunningTool[],
  stream: Promise<void>,
  signal?: AbortSignal,
): Promise<void> {
  let firstReason: unknown;

  for (const { ended } of tools) {
    ended.catch((error: unknown) => {
      firstReason ??= error;
    });
  }

  const allEnded = Promise.all(tools.map(({ ended }) => ended));

  try {
    await stopOnAbort(Promise.all([allEnded, stream]), signal);
  } catch (error) {
    signal?.throwIfAborted();

    // When a program fails, the stream to it breaks at the same moment. The
    // program knows why, so it gets some time to say so.
    await waitPatiently(allEnded.catch(() => undefined));

    throw firstReason ?? error;
  } finally {
    stream.catch(() => undefined);
    await Promise.all(tools.map(({ stop }) => stop()));
  }
}

/** Fails as soon as the operator stops the work, whatever it waits for. */
export function stopOnAbort<T>(
  work: Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  if (!signal) {
    return work;
  }

  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason as Error);

    if (signal.aborted) {
      abort();
    }

    signal.addEventListener('abort', abort, { once: true });

    work
      .then(resolve, reject)
      .finally(() => signal.removeEventListener('abort', abort));
  });
}

/** What a program prints. */
async function readOutput(command: ToolCommand): Promise<string> {
  const tool = start(command);
  let output = '';

  tool.stdin?.end();

  tool.stdout.setEncoding('utf8').on('data', (text: string) => {
    output += text;
  });

  await tool.ended;

  return output.trim();
}

const isMissing = (error: unknown) =>
  error instanceof Error &&
  (error.cause as { code?: string } | undefined)?.code === 'ENOENT';

/** The version of an installed program, or 0 without one. */
async function findMajor(command: string): Promise<number> {
  try {
    const version = await readOutput({ command, args: ['--version'] });

    return Number(/\s(\d+)/.exec(version)?.[1] ?? 0);
  } catch (error) {
    if (isMissing(error)) {
      return 0;
    }

    throw error;
  }
}

export type PgTool = {
  major: number;
  start: (args: string[]) => Promise<RunningTool>;
};

/**
 * PostgreSQL's tools refuse a server or a dump that is newer than they are, and
 * can send an older server what it doesn't know. Unless the same version is
 * installed, this runs it with Docker.
 */
export async function findPgTool(
  name: 'pg_dump' | 'pg_restore',
  major: number,
  { host, port, user, password, database }: DatabaseConnection,
): Promise<PgTool> {
  const env = {
    PGHOST: host,
    PGPORT: String(port),
    PGUSER: user,
    PGPASSWORD: password,
    PGDATABASE: database,
  };

  if ((await findMajor(name)) === major) {
    return {
      major,
      start: (args) => Promise.resolve(start({ command: name, args, env })),
    };
  }

  if ((await findMajor('docker')) === 0) {
    throw new Error(`This needs ${name} ${major}, or Docker to run it with`);
  }

  return {
    major,
    start: async (args) => {
      // Created and started separately, so that there is always an ID to remove
      // it by. It holds the password for as long as it exists.
      const id = await readOutput({
        command: 'docker',
        args: [
          ...['create', '--init', '-i', '--network', 'host'],
          // Docker would otherwise keep a readable copy of the whole output.
          ...['--log-driver', 'none'],
          // Without a value, so that the password isn't in the list of
          // processes.
          ...Object.keys(env).flatMap((key) => ['-e', key]),
          ...[`postgres:${major}-alpine`, name, ...args],
        ],
        env,
      });

      return start(
        { command: 'docker', args: ['start', '--attach', '-i', id] },
        {
          name,
          cleanUp: async () => {
            await readOutput({ command: 'docker', args: ['rm', '-f', id] });
          },
        },
      );
    },
  };
}
