import type { Account } from '../../generated/prisma/client';

/** What decides whether someone may set up a second factor. */
export type SecondFactorOwner = {
  isOwner: boolean;
  /** Whether signing in already takes a code. */
  isOn: boolean;
  /**
   * Null if they haven't chosen one with a link since they became an owner. A
   * link for an employee takes less than one for an owner.
   */
  passwordChosenAt: Account['updatedAt'] | null;
};

/** The only time that these can be read. */
export type SecondFactorSetUp = {
  /** For an authenticator app. Holds the secret. */
  uri: string;
  recoveryCodes: string[];
};

/** The session is replaced by one with a second factor, in these cookies. */
export type SecondFactorConfirmation =
  | { result: 'confirmed'; cookies: string[] }
  | { result: 'wrong_code' }
  | { result: 'not_started' };
