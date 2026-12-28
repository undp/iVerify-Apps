import { describe, expect, it } from 'vitest';
import {
  monthWeeks,
  ordered,
  parseDateString,
  presetOf,
  presetRange,
  toDateString,
} from './date-range';

describe('toDateString and parseDateString', () => {
  it('write and read a day in the local time zone', () => {
    expect(toDateString(new Date(2026, 5, 5))).toBe('2026-06-05');
    expect(parseDateString('2026-06-05')).toEqual(new Date(2026, 5, 5));
  });

  it('refuse what is not a real day', () => {
    expect(parseDateString('2026-02-30')).toBeNull();
    expect(parseDateString('2026-6-5')).toBeNull();
    expect(parseDateString('')).toBeNull();
  });
});

describe('presetRange', () => {
  const now = new Date(2026, 9, 21, 15, 30);

  it('ends today and starts that long before', () => {
    expect(presetRange('day', now)).toEqual({
      from: '2026-10-20',
      to: '2026-10-21',
    });
    expect(presetRange('week', now)).toEqual({
      from: '2026-10-14',
      to: '2026-10-21',
    });
    expect(presetRange('twoWeeks', now)).toEqual({
      from: '2026-10-07',
      to: '2026-10-21',
    });
    expect(presetRange('month', now)).toEqual({
      from: '2026-09-21',
      to: '2026-10-21',
    });
  });

  it('counts a month across the turn of the year', () => {
    expect(presetRange('month', new Date(2026, 0, 15))).toEqual({
      from: '2025-12-15',
      to: '2026-01-15',
    });
  });

  it('knows which shortcut a period is, and none for a period of its own', () => {
    expect(presetOf(presetRange('twoWeeks', now), now)).toBe('twoWeeks');
    expect(presetOf({ from: '2026-10-01', to: '2026-10-02' }, now)).toBeNull();
    expect(presetOf({ from: '', to: '' }, now)).toBeNull();
  });
});

describe('monthWeeks', () => {
  it('starts on Monday, with blanks before the first and after the last day', () => {
    // October 2026 starts on a Thursday and has 31 days
    const weeks = monthWeeks(2026, 9);
    expect(weeks[0].map((day) => day?.getDate() ?? null)).toEqual([
      null,
      null,
      null,
      1,
      2,
      3,
      4,
    ]);
    expect(weeks).toHaveLength(5);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks[4].map((day) => day?.getDate() ?? null)).toEqual([
      26,
      27,
      28,
      29,
      30,
      31,
      null,
    ]);
  });

  it('gives February its 28 or 29 days', () => {
    const days = (year: number) =>
      monthWeeks(year, 1).flat().filter(Boolean).length;
    expect(days(2026)).toBe(28);
    expect(days(2028)).toBe(29);
  });
});

describe('ordered', () => {
  it('puts the two ends in order', () => {
    expect(ordered('2026-06-20', '2026-06-05')).toEqual({
      from: '2026-06-05',
      to: '2026-06-20',
    });
    expect(ordered('2026-06-05', '2026-06-05')).toEqual({
      from: '2026-06-05',
      to: '2026-06-05',
    });
  });
});
