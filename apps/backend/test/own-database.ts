import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import {
  withClient,
  type DatabaseConnection,
} from '../scripts/backup/connection';

export const newDatabaseName = (kind: string) =>
  `laundy_${kind}_${randomUUID().replaceAll('-', '').slice(0, 12)}`;

/**
 * Gives a test file a database of its own, which it creates and drops itself.
 * Import this before anything else: the app reads the name as soon as its
 * module is loaded.
 */
export const OWN_DATABASE = newDatabaseName('own');

process.env.BACKEND_DB_NAME = OWN_DATABASE;

export function connectionTo(database: string): DatabaseConnection {
  return {
    host: process.env.BACKEND_DB_HOST ?? '',
    port: Number(process.env.BACKEND_DB_PORT),
    user: process.env.BACKEND_DB_USER ?? '',
    password: process.env.BACKEND_DB_PASSWORD ?? '',
    database,
  };
}

/** Before the app starts. */
export function createOwnDatabase(): void {
  execFileSync('node_modules/.bin/prisma', ['migrate', 'deploy'], {
    env: process.env,
    stdio: 'ignore',
  });
}

export async function dropDatabase(name: string): Promise<void> {
  await withClient(connectionTo('postgres'), (client) =>
    client.query(`DROP DATABASE ${name} WITH (FORCE)`),
  );
}
