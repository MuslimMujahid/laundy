import { randomUUID } from 'node:crypto';

export const newDatabaseName = (kind: string) =>
  `laundy_${kind}_${randomUUID().replaceAll('-', '').slice(0, 12)}`;

/**
 * Gives a test file a database of its own, which it creates and drops itself.
 * Import this before anything else: the app reads the name as soon as its
 * module is loaded.
 */
export const OWN_DATABASE = newDatabaseName('own');

process.env.BACKEND_DB_NAME = OWN_DATABASE;
