import {
  SecondFactorConfirmation,
  SecondFactorOwner,
  SecondFactorSetUp,
} from '../entities';

export interface ISecondFactorRepository {
  findOwner(userId: string): Promise<SecondFactorOwner>;

  /**
   * Saves a new secret, which counts once its first code has been entered.
   * Null if the password is wrong.
   *
   * @param cookie The request's cookies, which say who is signed in.
   */
  setUp(cookie: string, password: string): Promise<SecondFactorSetUp | null>;

  /** Turns it on, if the code comes from the app with the new secret. */
  confirm(cookie: string, code: string): Promise<SecondFactorConfirmation>;
}

export const SECOND_FACTOR_REPOSITORY = Symbol('ISecondFactorRepository');
