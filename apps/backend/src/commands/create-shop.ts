/**
 * Creates a provider with a shop and its first owner, then prints the owner's
 * password link:
 *   bun run --cwd apps/backend shop:create --provider "Laundry Co" \
 *     --shop "Laundry Co Menteng" --time-zone Asia/Jakarta --mode web \
 *     --owner-name "Rina" --owner-email rina@example.com
 * In the production image: node dist/src/commands/create-shop.js ...
 */
import { parseArgs } from 'node:util';
import { SetUpShopService } from '../modules/staff/services';
import { readShopOptions } from './shop-options';
import { printPasswordLink, runCommand } from './run-command';

void runCommand(async (app) => {
  const { values } = parseArgs({
    options: {
      provider: { type: 'string' },
      shop: { type: 'string' },
      'time-zone': { type: 'string' },
      mode: { type: 'string' },
      'owner-name': { type: 'string' },
      'owner-email': { type: 'string' },
    },
  });

  const link = await app.get(SetUpShopService).create(readShopOptions(values));

  printPasswordLink(app, link);
});
