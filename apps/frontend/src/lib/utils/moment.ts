/** How far apart both clocks may run before one counts as changed. */
const TOLERANCE_MS = 5000;

/**
 * A moment on both clocks of the browser. `wall` goes on while the device
 * sleeps, but anyone can set it. Nobody can set `uptime`, but it may stand
 * still during sleep.
 */
export type Moment = { wall: number; uptime: number };

export function readMoment(): Moment {
  return { wall: Date.now(), uptime: performance.now() };
}

/**
 * The time from one moment to another. Infinite if the clock was set back in
 * between, because then nobody knows how long it was.
 */
export function elapsedBetween(from: Moment, to: Moment): number {
  const wall = to.wall - from.wall;
  const uptime = to.uptime - from.uptime;

  // `to` was read before `from`, so whatever the clock did came before both.
  if (uptime < 0) {
    return 0;
  }

  return uptime - wall > TOLERANCE_MS ? Infinity : Math.max(0, wall);
}
