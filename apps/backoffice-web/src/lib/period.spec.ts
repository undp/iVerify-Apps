import { describe, expect, it } from 'vitest';
import { isPeriod, periodStart } from './period';

// Wednesday 14 October 2026, in the afternoon
const now = new Date(2026, 9, 14, 15, 30);
const local = (iso: string) => new Date(iso);

describe('periodStart', () => {
  it('starts today at midnight', () => {
    expect(local(periodStart('today', now))).toEqual(new Date(2026, 9, 14));
  });

  it('starts the week on the Monday, also when today is a Sunday', () => {
    expect(local(periodStart('week', now))).toEqual(new Date(2026, 9, 12));
    expect(local(periodStart('week', new Date(2026, 9, 18, 9)))).toEqual(
      new Date(2026, 9, 12),
    );
    expect(local(periodStart('week', new Date(2026, 9, 12, 9)))).toEqual(
      new Date(2026, 9, 12),
    );
  });

  it('starts the month and the year on their first day', () => {
    expect(local(periodStart('month', now))).toEqual(new Date(2026, 9, 1));
    expect(local(periodStart('year', now))).toEqual(new Date(2026, 0, 1));
  });
});

describe('isPeriod', () => {
  it('knows the periods', () => {
    expect(isPeriod('week')).toBe(true);
    expect(isPeriod('decade')).toBe(false);
    expect(isPeriod(null)).toBe(false);
  });
});
