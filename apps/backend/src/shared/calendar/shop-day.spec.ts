import { dayAt } from './shop-day';

describe('dayAt', () => {
  it("uses the shop's calendar", () => {
    const now = new Date('2026-12-26T16:30:00.000Z');

    expect(dayAt(now, 'Asia/Jakarta')).toBe('2026-12-26');
    expect(dayAt(now, 'Asia/Jayapura')).toBe('2026-12-27');
  });
});
