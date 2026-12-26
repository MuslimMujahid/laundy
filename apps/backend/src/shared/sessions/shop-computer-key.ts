import { createHash, randomBytes } from 'node:crypto';

const DAY_SECONDS = 24 * 60 * 60;

/** Better Auth puts its own prefix in front of the name. */
export const SHOP_COMPUTER_COOKIE = 'shop_computer';

/** The longest that browsers keep a cookie. */
export const SHOP_COMPUTER_COOKIE_AGE = { maxAge: 400 * DAY_SECONDS };

/** Who has the key is at the shop, so only its browser keeps it. */
export const createShopComputerKey = () =>
  randomBytes(32).toString('base64url');

/** The key is random, so its hash can't be guessed and needs no salt. */
export function hashShopComputerKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}
