import type { DayRange } from '../../../database/entities';
import { badRequest } from '../../../shared/errors';

/** A year with a leap day. */
const MAX_DAYS = 366;

const DAY_MS = 24 * 60 * 60_000;

export type PeriodRequest =
  | { period: 'day' | 'week' | 'month'; day?: string }
  | { period: 'custom'; from: string; to: string };

const toDay = (ms: number) =>
  new Date(ms).toISOString().slice(0, '2026-12-26'.length);

const shiftDays = (day: string, days: number) =>
  toDay(Date.parse(day) + days * DAY_MS);

/** Both days included. */
const countDays = ({ from, to }: DayRange) =>
  (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;

/** The month of a day, or one that is `offset` months later. */
function monthOf(day: string, offset = 0): DayRange {
  const [year = 0, month = 1] = day.split('-').map(Number);

  return {
    from: toDay(Date.UTC(year, month - 1 + offset, 1)),
    to: toDay(Date.UTC(year, month + offset, 0)),
  };
}

function weekOf(day: string): DayRange {
  const daysSinceMonday = (new Date(day).getUTCDay() + 6) % 7;
  const from = shiftDays(day, -daysSinceMonday);

  return { from, to: shiftDays(from, 6) };
}

/** What `now` is on the shop's calendar. */
export function dayAt(now: Date, timeZone: string): string {
  // Sweden writes a day as 2026-12-26.
  return new Intl.DateTimeFormat('sv-SE', { timeZone }).format(now);
}

function findRange(request: PeriodRequest, today: string): DayRange {
  if (request.period === 'custom') {
    const range = { from: request.from, to: request.to };
    const days = countDays(range);

    if (days < 1 || days > MAX_DAYS) {
      throw badRequest(
        `Choose 1 to ${MAX_DAYS} days, with the first one before the last`,
      );
    }

    return range;
  }

  const day = request.day ?? today;

  switch (request.period) {
    case 'day':
      return { from: day, to: day };
    case 'week':
      return weekOf(day);
    case 'month':
      return monthOf(day);
  }
}

/**
 * The days of a period, and the ones to compare them with. A period that isn't
 * over is compared with as many days of the one before as it has begun.
 */
export function resolvePeriod(
  request: PeriodRequest,
  today: string,
): { range: DayRange; previous: DayRange } {
  const range = findRange(request, today);

  const before =
    request.period === 'month'
      ? monthOf(range.from, -1)
      : {
          from: shiftDays(range.from, -countDays(range)),
          to: shiftDays(range.from, -1),
        };

  const isRunning = range.from <= today && today < range.to;

  if (!isRunning) {
    return { range, previous: before };
  }

  const lastDay = shiftDays(
    before.from,
    countDays({ from: range.from, to: today }) - 1,
  );

  return {
    range,
    previous: {
      from: before.from,
      to: lastDay < before.to ? lastDay : before.to,
    },
  };
}
