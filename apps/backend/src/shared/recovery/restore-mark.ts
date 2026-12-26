/**
 * Says that a database came from a backup, and until when that has records. It
 * has a schema of its own, because the backup may be from before Laundy knew
 * about recoveries, and Prisma only looks after the schema `public`.
 */
export const RESTORE_MARK = {
  create: `
    CREATE SCHEMA IF NOT EXISTS restored;
    CREATE TABLE IF NOT EXISTS restored.backup ("recordsUntil" timestamptz NOT NULL)`,
  /** Adds to a mark that the backup had already. */
  add: `INSERT INTO restored.backup VALUES ($1)`,
  exists: `SELECT to_regclass('restored.backup') IS NOT NULL AS "exists"`,
  /** The earliest, because everything since then may be missing. */
  read: `SELECT min("recordsUntil") AS "recordsUntil" FROM restored.backup`,
  remove: `DROP SCHEMA restored CASCADE`,
} as const;
