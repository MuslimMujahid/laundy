/**
 * Prints a new password link for an owner, for when no other owner can make
 * one. It ends their earlier links:
 *   bun run --cwd apps/backend shop:owner-link rina@example.com
 * In the production image: node dist/src/commands/create-owner-link.js ...
 */
import { SetUpShopService } from '../modules/staff/services';
import { printPasswordLink, runCommand } from './run-command';

void runCommand(async (app) => {
  const [email, ...rest] = process.argv.slice(2);

  if (!email || rest.length > 0) {
    throw new Error('Usage: shop:owner-link <email>');
  }

  const link = await app
    .get(SetUpShopService)
    .createOwnerLink(email.trim().toLowerCase());

  printPasswordLink(app, link);
});
