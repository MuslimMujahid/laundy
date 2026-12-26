/**
 * Makes a database that came from a backup safe to use. It is for every shop in
 * it, and has to run before Laundy starts on it:
 *   bun run --cwd apps/backend shop:begin-recovery --database laundy_restored
 * It ends every password, link and session, removes every shop computer, and
 * blocks each open order until an owner has checked it.
 * For records that db:restore didn't restore, such as a hosting provider's copy,
 * add until when they go: --records-until 2026-12-26T23:00:00+07:00
 * In the production image: node dist/src/commands/begin-recovery.js ...
 */
import { parseArgs } from 'node:util';
import { RecoveryService } from '../modules/recovery/services';
import { runCommand } from './run-command';

/** Without a time zone, it would depend on the server's. */
const EXACT_TIME =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

/** `Date` makes 3 March of 31 February, and the next day of 24:00. */
function isOnCalendar(minute: string): boolean {
  const time = new Date(`${minute}Z`);

  return !Number.isNaN(time.getTime()) && time.toISOString().startsWith(minute);
}

function readTime(value: string): Date {
  const time = new Date(value);

  if (!EXACT_TIME.test(value) || !isOnCalendar(value.slice(0, 16))) {
    throw new Error(
      '--records-until must be a time with its zone, such as 2026-12-26T23:00:00+07:00',
    );
  }

  return time;
}

void runCommand(async (app) => {
  const { values } = parseArgs({
    options: {
      database: { type: 'string' },
      'records-until': { type: 'string' },
    },
  });

  if (!values.database) {
    throw new Error(
      'Usage: shop:begin-recovery --database <name> [--records-until <time>]',
    );
  }

  const givenTime = values['records-until'];

  const { recordsUntil, startedAt, shops } = await app
    .get(RecoveryService)
    .begin({
      database: values.database,
      recordsUntil: givenTime === undefined ? null : readTime(givenTime),
    });

  console.log(
    `Everything saved from ${recordsUntil.toISOString()} to ${startedAt.toISOString()} is missing.`,
  );

  for (const shop of shops) {
    console.log(
      `${shop.name} (${shop.id}): ${shop.uncheckedTickets} open orders to check, next ticket number ${shop.nextTicketNumber}, ` +
        `owners in the backup: ${shop.owners.join(', ') || 'none'}`,
    );
  }

  console.log(
    'Nobody can sign in now. Find out who owns each shop today, and make their link with shop:owner-link.',
  );
});
