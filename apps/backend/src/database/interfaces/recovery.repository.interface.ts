import type { RecoveringShop, Recovery } from '../entities';

export type BeginRecoveryData = Recovery & {
  /** No shop may give an order or a home pickup a lower number from now on. */
  lowestNumber: number;
};

export interface IRecoveryTransaction {
  /** Keeps every shop from being changed until the end. */
  lockShops(): Promise<void>;

  /**
   * Removes the mark that a restore left, and returns until when its backup has
   * records. Null if there is none.
   */
  takeRestoreMark(): Promise<Date | null>;

  /**
   * For every shop: ends each way to get in, marks each ticket that isn't
   * collected or cancelled as unchecked, and raises the next numbers.
   */
  begin(data: BeginRecoveryData): Promise<RecoveringShop[]>;
}

export interface IRecoveryRepository {
  /** Whether this is a restored database whose recovery hasn't begun. */
  hasRestoreMark(): Promise<boolean>;

  /** False for a database from before Laundy knew about recoveries. */
  canRecover(): Promise<boolean>;

  /** Commits when `work` resolves. Saves nothing when it rejects. */
  runRecovery<T>(
    work: (recovery: IRecoveryTransaction) => Promise<T>,
  ): Promise<T>;
}

export const RECOVERY_REPOSITORY = Symbol('IRecoveryRepository');
