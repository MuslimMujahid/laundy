const MINUTE_MS = 60 * 1000;

export const IDLE_MINUTES = 30;
export const LONGEST_SESSION_HOURS = 12;

/** When a session ends, however much it is used. */
export function latestExpiry(signedInAt: Date): Date {
  return new Date(
    signedInAt.getTime() + LONGEST_SESSION_HOURS * 60 * MINUTE_MS,
  );
}

/** When a session at the shop ends if nobody touches the computer again. */
export function idleExpiry(signedInAt: Date): Date {
  const idleUntil = new Date(Date.now() + IDLE_MINUTES * MINUTE_MS);
  const latest = latestExpiry(signedInAt);

  return idleUntil < latest ? idleUntil : latest;
}
