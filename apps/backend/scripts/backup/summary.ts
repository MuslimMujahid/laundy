import type { Client } from 'pg';
import { quoteName } from './connection';

/**
 * Never in a backup. Restoring them would let people in again who had signed
 * out, or who had lost their access.
 */
export const LEFT_OUT_TABLES = ['session', 'session_context', 'verification'];

type TableSummary = { rows: number; fingerprint: string };

export type ShopSummary = {
  id: string;
  name: string;
  nextTicketNumber: number;
  tickets: number;
  ticketTotalIdr: number;
  payments: number;
  paidIdr: number;
  collections: number;
  cancellations: number;
  openHolds: number;
  actions: number;
};

/** What each table holds, to compare it with another database. */
export type TableSummaries = Record<string, TableSummary>;

const SHOPS = `
  SELECT shop.id, shop.name, shop."nextTicketNumber",
    (SELECT count(*) FROM ticket WHERE "shopId" = shop.id) AS tickets,
    (SELECT coalesce(sum("totalIdr"), 0) FROM ticket WHERE "shopId" = shop.id) AS "ticketTotalIdr",
    (SELECT count(*) FROM payment WHERE "shopId" = shop.id) AS payments,
    (SELECT coalesce(sum("amountIdr"), 0) FROM payment WHERE "shopId" = shop.id) AS "paidIdr",
    (SELECT count(*) FROM collection WHERE "shopId" = shop.id) AS collections,
    (SELECT count(*) FROM cancellation WHERE "shopId" = shop.id) AS cancellations,
    (SELECT count(*) FROM hold WHERE "shopId" = shop.id AND "resolvedActionId" IS NULL) AS "openHolds",
    (SELECT count(*) FROM action WHERE "shopId" = shop.id) AS actions
  FROM shop
  ORDER BY shop.name, shop.id`;

/** Reads every record, so run it in a transaction with a single snapshot. */
export async function readTables(client: Client): Promise<TableSummaries> {
  // A record is compared as text, which depends on these.
  await client.query(`SET LOCAL TimeZone = 'UTC'`);
  await client.query(`SET LOCAL DateStyle = 'ISO, YMD'`);

  const { rows: names } = await client.query<{ name: string }>(
    `SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`,
  );

  const tables: TableSummaries = {};

  for (const { name } of names) {
    if (LEFT_OUT_TABLES.includes(name)) {
      continue;
    }

    const { rows } = await client.query<{ rows: string; fingerprint: string }>(
      `SELECT count(*) AS rows, md5(coalesce(string_agg(hash, '' ORDER BY hash), '')) AS fingerprint
       FROM (SELECT md5(record::text) AS hash FROM public.${quoteName(name)} record) hashes`,
    );

    const [table] = rows;

    if (table) {
      tables[name] = {
        rows: Number(table.rows),
        fingerprint: table.fingerprint,
      };
    }
  }

  return tables;
}

/** PostgreSQL's codes for a table and a column that don't exist. */
const OTHER_VERSION = ['42P01', '42703'];

/**
 * For the operator to read. The database may be from another version of Laundy,
 * such as right before a migration. A backup has to work then too, so without
 * these tables there is just no summary.
 */
export async function readShops(client: Client): Promise<ShopSummary[] | null> {
  await client.query('SAVEPOINT shops');

  try {
    const { rows } =
      await client.query<Record<keyof ShopSummary, string>>(SHOPS);

    // PostgreSQL sends counts and sums as text.
    return rows.map(({ id, name, ...counts }) => ({
      id,
      name,
      nextTicketNumber: Number(counts.nextTicketNumber),
      tickets: Number(counts.tickets),
      ticketTotalIdr: Number(counts.ticketTotalIdr),
      payments: Number(counts.payments),
      paidIdr: Number(counts.paidIdr),
      collections: Number(counts.collections),
      cancellations: Number(counts.cancellations),
      openHolds: Number(counts.openHolds),
      actions: Number(counts.actions),
    }));
  } catch (error) {
    if (!OTHER_VERSION.includes((error as { code?: string }).code ?? '')) {
      throw error;
    }

    await client.query('ROLLBACK TO SAVEPOINT shops');

    return null;
  }
}

/** Names every table that isn't the same, without showing what is in it. */
export function findDifferences(
  expected: TableSummaries,
  found: TableSummaries,
): string[] {
  const names = new Set([...Object.keys(expected), ...Object.keys(found)]);

  return [...names].sort().flatMap((name) => {
    const before = expected[name];
    const after = found[name];

    if (!before || !after) {
      return [`${name} (only in the ${before ? 'backup' : 'new database'})`];
    }

    if (before.rows !== after.rows) {
      return [`${name} (${after.rows} rows instead of ${before.rows})`];
    }

    return before.fingerprint === after.fingerprint
      ? []
      : [`${name} (different content)`];
  });
}
