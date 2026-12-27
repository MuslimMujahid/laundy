import type { Ticket } from '../../../database/entities';

/**
 * The time of the next change to a ticket. Always later than the one before,
 * even if the server's clock was set back, so the history stays in order and
 * the ready time is that of the last finish.
 */
export function nextChangeTime({
  intakeAt,
  changes,
  payment,
  holds,
  corrections,
  checks,
  deliveryChanges,
  trips,
}: Ticket): Date {
  const previous = Math.max(
    intakeAt.getTime(),
    changes[0]?.changedAt.getTime() ?? 0,
    payment?.recordedAt.getTime() ?? 0,
    corrections[0]?.correctedAt.getTime() ?? 0,
    checks[0]?.checkedAt.getTime() ?? 0,
    deliveryChanges[0]?.changedAt.getTime() ?? 0,
    (trips[0]?.outcome?.endedAt ?? trips[0]?.departedAt)?.getTime() ?? 0,
    ...holds.map(({ openedAt, resolution }) =>
      (resolution?.resolvedAt ?? openedAt).getTime(),
    ),
  );

  return new Date(Math.max(Date.now(), previous + 1));
}
