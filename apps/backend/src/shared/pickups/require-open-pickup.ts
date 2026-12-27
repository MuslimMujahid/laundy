import { ErrorCodes, conflict } from '../errors';

/** Refuses one that became an order or was cancelled. It never opens again. */
export function requireOpenPickup({ endedAt }: { endedAt: Date | null }): void {
  if (endedAt) {
    throw conflict(
      ErrorCodes.PICKUP_CHANGED,
      'This request became an order or was cancelled already',
    );
  }
}
