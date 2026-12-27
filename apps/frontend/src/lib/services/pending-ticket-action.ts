import { z } from "zod";

const pendingTicketActionSchema = z.object({
  shopId: z.string(),
  ticketId: z.string(),
  reference: z.string(),
  actionId: z.uuid(),
});

export type PendingTicketAction = z.infer<typeof pendingTicketActionSchema>;

/** Changes that must never look undone after a reload while they're unknown. */
export type OneTimeAction = "payment" | "collection" | "departure";

function keyPrefix(action: OneTimeAction): string {
  return `laundy.pending-${action}.`;
}

function read(key: string): PendingTicketAction | null {
  const stored = sessionStorage.getItem(key);

  return stored === null
    ? null
    : pendingTicketActionSchema.parse(JSON.parse(stored));
}

/**
 * The action ID of such a change whose result staff haven't seen yet.
 * It survives a reload, so it can be looked up instead of being done twice.
 * Only IDs and the reference are stored, never customer details or amounts.
 */
export function readPendingTicketAction(
  action: OneTimeAction,
  ticketId: string,
): string | null {
  return read(keyPrefix(action) + ticketId)?.actionId ?? null;
}

/** Every ticket of this shop with such a change. */
export function listPendingTicketActions(
  action: OneTimeAction,
  shopId: string,
): PendingTicketAction[] {
  return Object.keys(sessionStorage)
    .filter((key) => key.startsWith(keyPrefix(action)))
    .map(read)
    .filter((pending) => pending !== null)
    .filter((pending) => pending.shopId === shopId);
}

export function writePendingTicketAction(
  action: OneTimeAction,
  pending: PendingTicketAction,
): void {
  sessionStorage.setItem(
    keyPrefix(action) + pending.ticketId,
    JSON.stringify(pending),
  );
}

export function clearPendingTicketAction(
  action: OneTimeAction,
  ticketId: string,
): void {
  sessionStorage.removeItem(keyPrefix(action) + ticketId);
}
