/**
 * Adds an owner to a shop whose records are from before that person came, and
 * prints their password link. Only for after a recovery:
 *   bun run --cwd apps/backend shop:add-owner --shop-id <ID> \
 *     --owner-name "Rina" --owner-email rina@example.com
 * The ID is in the output of shop:begin-recovery.
 * In the production image: node dist/src/commands/add-owner.js ...
 */
import { parseArgs } from 'node:util';
import { SetUpShopService } from '../modules/staff/services';
import { readNewOwnerOptions } from './shop-options';
import { printPasswordLink, runCommand } from './run-command';

void runCommand(async (app) => {
  const { values } = parseArgs({
    options: {
      'shop-id': { type: 'string' },
      'owner-name': { type: 'string' },
      'owner-email': { type: 'string' },
    },
  });

  const link = await app
    .get(SetUpShopService)
    .addOwner(readNewOwnerOptions(values));

  printPasswordLink(app, link);
});
