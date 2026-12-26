const MOST_WRONG = 5;
const WINDOW_MS = 15 * 60 * 1000;

/**
 * Stops someone from guessing the password in a session that was left open.
 * Signing in has its own limit. This one is per server process and forgets on a
 * restart, which still leaves far too few guesses.
 */
export class PasswordAttempts {
  private readonly wrong = new Map<string, { count: number; until: number }>();

  isBlocked(userId: string): boolean {
    return (this.find(userId)?.count ?? 0) >= MOST_WRONG;
  }

  /** Counts before the password is checked, so that none slip through. */
  begin(userId: string): void {
    const { count, until } = this.find(userId) ?? {
      count: 0,
      until: Date.now() + WINDOW_MS,
    };

    this.wrong.set(userId, { count: count + 1, until });
  }

  succeed(userId: string): void {
    this.wrong.delete(userId);
  }

  private find(userId: string) {
    for (const [id, { until }] of this.wrong) {
      if (until <= Date.now()) {
        this.wrong.delete(id);
      }
    }

    return this.wrong.get(userId);
  }
}
