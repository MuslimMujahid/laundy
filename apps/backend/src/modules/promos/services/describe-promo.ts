import type { OwnedPromo } from '../../../database/entities';

export type PromoState = 'running' | 'planned' | 'over';

/** Adds whether staff can give it on this day. */
export function withState(
  promo: OwnedPromo,
  day: string,
): OwnedPromo & { state: PromoState } {
  const { endedAt, firstDay, lastDay } = promo;

  // Days are text such as "2026-12-26", which also sorts as a day.
  if (endedAt || (lastDay !== null && lastDay < day)) {
    return { ...promo, state: 'over' };
  }

  return {
    ...promo,
    state: firstDay !== null && firstDay > day ? 'planned' : 'running',
  };
}
