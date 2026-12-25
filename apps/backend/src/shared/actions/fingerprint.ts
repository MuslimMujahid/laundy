import { createHash } from 'node:crypto';
import { HttpStatus } from '@nestjs/common';
import { ApiException, ErrorCodes } from '../errors';

/** Tells a repeated request from a changed one without storing its content. */
export function fingerprintOf(content: unknown[]): string {
  return createHash('sha256').update(JSON.stringify(content)).digest('hex');
}

/** Refuses a request that reuses the ID of an action with other content. */
export function requireSameFingerprint(
  existing: { fingerprint: string },
  fingerprint: string,
  details?: Record<string, unknown>,
): void {
  if (existing.fingerprint !== fingerprint) {
    throw new ApiException({
      code: ErrorCodes.ACTION_CONTENT_MISMATCH,
      message: 'This action ID was already used for something else',
      details,
      status: HttpStatus.CONFLICT,
    });
  }
}
