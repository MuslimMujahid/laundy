import { dayAt, resolvePeriod } from './resolve-period';

describe('resolvePeriod', () => {
  it('compares a month that is over with the whole month before', () => {
    expect(
      resolvePeriod({ period: 'month', day: '2026-11-15' }, '2026-12-27'),
    ).toEqual({
      range: { from: '2026-11-01', to: '2026-11-30' },
      previous: { from: '2026-10-01', to: '2026-10-31' },
    });
  });

  it('compares a running month with as many days of the one before', () => {
    expect(resolvePeriod({ period: 'month' }, '2026-12-27')).toEqual({
      range: { from: '2026-12-01', to: '2026-12-31' },
      previous: { from: '2026-11-01', to: '2026-11-27' },
    });
  });

  it('compares 30 March with all of February', () => {
    expect(resolvePeriod({ period: 'month' }, '2027-03-30').previous).toEqual({
      from: '2027-02-01',
      to: '2027-02-28',
    });
  });

  it('compares January with December of the year before', () => {
    expect(
      resolvePeriod({ period: 'month', day: '2027-01-31' }, '2027-02-01')
        .previous,
    ).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });

  it('begins a week on Monday and compares Monday to Wednesday', () => {
    // 30 December 2026 is a Wednesday.
    expect(resolvePeriod({ period: 'week' }, '2026-12-30')).toEqual({
      range: { from: '2026-12-28', to: '2027-01-03' },
      previous: { from: '2026-12-21', to: '2026-12-23' },
    });

    // A Sunday belongs to the week that began six days earlier.
    expect(
      resolvePeriod({ period: 'week', day: '2026-12-27' }, '2026-12-30').range,
    ).toEqual({ from: '2026-12-21', to: '2026-12-27' });
  });

  it('compares a day with the day before', () => {
    expect(resolvePeriod({ period: 'day' }, '2027-01-01')).toEqual({
      range: { from: '2027-01-01', to: '2027-01-01' },
      previous: { from: '2026-12-31', to: '2026-12-31' },
    });
  });

  it('compares chosen days with as many right before them', () => {
    const chosen = {
      period: 'custom',
      from: '2026-12-11',
      to: '2026-12-20',
    } as const;

    expect(resolvePeriod(chosen, '2026-12-27').previous).toEqual({
      from: '2026-12-01',
      to: '2026-12-10',
    });

    expect(resolvePeriod(chosen, '2026-12-13').previous).toEqual({
      from: '2026-12-01',
      to: '2026-12-03',
    });
  });

  it('takes up to 366 days, and never backwards', () => {
    const choose = (from: string, to: string) => () =>
      resolvePeriod({ period: 'custom', from, to }, '2026-12-27');

    expect(choose('2026-01-01', '2027-01-01')).not.toThrow();
    expect(choose('2026-01-01', '2027-01-02')).toThrow('Choose 1 to 366 days');
    expect(choose('2026-12-02', '2026-12-01')).toThrow('Choose 1 to 366 days');
  });
});

describe('dayAt', () => {
  it("uses the shop's calendar", () => {
    const now = new Date('2026-12-26T16:30:00.000Z');

    expect(dayAt(now, 'Asia/Jakarta')).toBe('2026-12-26');
    expect(dayAt(now, 'Asia/Jayapura')).toBe('2026-12-27');
  });
});
