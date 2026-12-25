export const ErrorCodes = {
  UNKNOWN: 'UNKNOWN',
  TOO_MANY_REQUEST: 'TOO_MANY_REQUEST',
  INTERNAL_SERVER_ERROR: 'INTERNAL_SERVER_ERROR',
  BAD_REQUEST: 'BAD_REQUEST',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  /** An action ID was reused with different content. */
  ACTION_CONTENT_MISMATCH: 'ACTION_CONTENT_MISMATCH',
  /** The quote used a rate list that is no longer current. */
  RATES_CHANGED: 'RATES_CHANGED',
} as const;

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];
