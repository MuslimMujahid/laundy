import { Client } from 'pg';

export type DatabaseConnection = {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
};

/** Runs some work on a connection of its own. */
export async function withClient<T>(
  connection: DatabaseConnection,
  work: (client: Client) => Promise<T>,
): Promise<T> {
  const client = new Client({
    ...connection,
    // Otherwise a server that doesn't answer keeps a nightly backup waiting.
    connectionTimeoutMillis: 10_000,
  });

  // Without this, losing the connection between two queries would end the
  // process before it can clean up. The next query fails anyway.
  client.on('error', () => undefined);

  try {
    await client.connect();
  } catch (error) {
    throw new Error(
      `Couldn't open the database ${connection.database}: ${error instanceof Error ? error.message : 'unknown reason'}`,
      { cause: error },
    );
  }

  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

export const quoteName = (name: string) => `"${name.replaceAll('"', '""')}"`;

export async function readServerMajor(client: Client): Promise<number> {
  const { rows } = await client.query<{ version: string }>(
    `SELECT current_setting('server_version_num') AS version`,
  );

  return Math.floor(Number(rows[0]?.version) / 10_000);
}

/** How the database compares and sorts text. */
export async function readLocale(client: Client): Promise<string> {
  const { rows } = await client.query<{ locale: string }>(
    `SELECT concat_ws(' ', pg_encoding_to_char(encoding), datcollate, datctype) AS locale
     FROM pg_database WHERE datname = current_database()`,
  );

  return rows[0]?.locale ?? '';
}
