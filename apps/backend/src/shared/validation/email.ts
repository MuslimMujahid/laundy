/**
 * The addresses that Better Auth accepts at sign-in, in lower case. Anyone
 * added with another one could never sign in.
 */
export const EMAIL_PATTERN =
  /^(?!\.)(?!.*\.\.)[a-z0-9_'+\-.]*[a-z0-9_+-]@(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/;

/** The longest address that can receive mail. */
export const MAX_EMAIL_LENGTH = 254;
