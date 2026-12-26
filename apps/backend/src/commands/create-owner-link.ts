/**
 * Prints a new password link for an owner, for when no other owner can make
 * one. It ends their earlier links:
 *   bun run --cwd apps/backend shop:owner-link rina@example.com
 * Add --reset-second-factor if they also lost their phone and recovery codes.
 * Add --make-owner if the records are older than their role as an owner.
 * In the production image: node dist/src/commands/create-owner-link.js ...
 */
import { parseArgs } from 'node:util';
import { SetUpShopService } from '../modules/staff/services';
import { printPasswordLink, runCommand } from './run-command';

void runCommand(async (app) => {
  const { values, positionals } = parseArgs({
    options: {
      'reset-second-factor': { type: 'boolean', default: false },
      'make-owner': { type: 'boolean', default: false },
    },
    allowPositionals: true,
  });

  const [email, ...rest] = positionals;

  if (!email || rest.length > 0) {
    throw new Error(
      'Usage: shop:owner-link <email> [--reset-second-factor] [--make-owner]',
    );
  }

  const link = await app
    .get(SetUpShopService)
    .createOwnerLink(email.trim().toLowerCase(), {
      resetSecondFactor: values['reset-second-factor'],
      makeOwner: values['make-owner'],
    });

  printPasswordLink(app, link);

  if (link.needsSecondFactor) {
    console.log(
      'They still need a code from their phone, or a recovery code. If they have neither, run this again with --reset-second-factor.',
    );
  }
});
