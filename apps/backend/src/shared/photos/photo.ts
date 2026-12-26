import { createHash } from 'node:crypto';

/** The browser makes photos much smaller than this. */
export const MAX_PHOTO_BYTES = 400_000;

/** SHA-256 in hexadecimal. */
export const hashPhoto = (jpeg: Uint8Array): string =>
  createHash('sha256').update(jpeg).digest('hex');

/** The bytes that every JPEG picture begins and ends with. */
const JPEG_START = Buffer.from([0xff, 0xd8, 0xff]);
const JPEG_END = Buffer.from([0xff, 0xd9]);

/** Null unless this is a whole JPEG picture that isn't too large. */
export function readPhoto(base64: string): Buffer | null {
  const jpeg = Buffer.from(base64, 'base64');

  // Node leaves out what isn't Base64, so that would go unnoticed.
  const isWhole = jpeg.toString('base64') === base64;

  return isWhole &&
    jpeg.length <= MAX_PHOTO_BYTES &&
    jpeg.subarray(0, JPEG_START.length).equals(JPEG_START) &&
    jpeg.subarray(-JPEG_END.length).equals(JPEG_END)
    ? jpeg
    : null;
}
