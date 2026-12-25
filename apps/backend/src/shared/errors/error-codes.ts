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
  /** The line is no longer in the state that the change was based on. */
  LINE_CHANGED: 'LINE_CHANGED',
  /** The ticket already has its one payment. */
  ALREADY_PAID: 'ALREADY_PAID',
  /** The page belongs to someone who is no longer signed in. */
  SESSION_CHANGED: 'SESSION_CHANGED',
} as const;

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];
