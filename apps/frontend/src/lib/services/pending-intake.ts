import { z } from "zod";

const pendingIntakeSchema = z.object({
  shopId: z.string(),
  actionId: z.uuid(),
});

function storageKey(shopId: string): string {
  return `laundy.pending-intake.${shopId}`;
}

/**
 * The action ID of a save whose result isn't known yet. It survives a reload,
 * so the save can be looked up. Only IDs are stored, never customer details.
 */
export function readPendingIntake(shopId: string): string | null {
  const stored = sessionStorage.getItem(storageKey(shopId));

  return stored === null
    ? null
    : pendingIntakeSchema.parse(JSON.parse(stored)).actionId;
}

export function writePendingIntake(shopId: string, actionId: string): void {
  sessionStorage.setItem(
    storageKey(shopId),
    JSON.stringify({ shopId, actionId }),
  );
}

export function clearPendingIntake(shopId: string): void {
  sessionStorage.removeItem(storageKey(shopId));
}
