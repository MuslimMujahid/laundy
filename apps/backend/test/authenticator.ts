import { createHmac } from 'node:crypto';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const PERIOD_SECONDS = 30;

function decodeBase32(text: string): Buffer {
  const bits = [...text]
    .map((letter) => BASE32.indexOf(letter).toString(2).padStart(5, '0'))
    .join('');

  const bytes = bits.match(/.{8}/g) ?? [];

  return Buffer.from(bytes.map((byte) => Number.parseInt(byte, 2)));
}

/**
 * Does what an authenticator app does with the picture it scans (RFC 6238).
 * Written separately, so that it also checks what Better Auth shows.
 */
export function codeFrom(uri: string, at = Date.now()): string {
  const secret = new URL(uri).searchParams.get('secret') ?? '';
  const counter = Buffer.alloc(8);

  counter.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / PERIOD_SECONDS)));

  const hash = createHmac('sha1', decodeBase32(secret))
    .update(counter)
    .digest();

  const offset = (hash.at(-1) ?? 0) & 15;
  const number = hash.readUInt32BE(offset) & 0x7fffffff;

  return String(number % 1_000_000).padStart(6, '0');
}

/** A code that the app doesn't show now, or shortly before or after. */
export function wrongCodeFrom(uri: string): string {
  const near = [-2, -1, 0, 1, 2].map((steps) =>
    codeFrom(uri, Date.now() + steps * PERIOD_SECONDS * 1000),
  );

  return ['000000', '111111', '222222', '333333', '444444', '555555'].find(
    (code) => !near.includes(code),
  ) as string;
}
