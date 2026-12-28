import { describe, expect, it } from 'vitest';
import { presetRange } from './date-range';
import {
  addressOf,
  isApplied,
  periodOf,
  toListFilters,
  valuesToSave,
} from './saved-filters';

// A Wednesday
const NOW = new Date(2026, 9, 28);

describe('Saving the filters of a list', () => {
  it('leaves out the filters that are not set', () => {
    expect(
      valuesToSave({ q: 'bridge', status: '', channel: '', from: '', to: '' }),
    ).toEqual([{ key: 'q', value: 'bridge' }]);
  });

  it.each(['day', 'week', 'twoWeeks', 'month'] as const)(
    'saves a time period that is the shortcut "%s" as that shortcut, not as dates',
    (preset) => {
      const saved = valuesToSave({ ...presetRange(preset, NOW) }, NOW);
      expect(saved).toEqual([{ key: 'period', value: preset }]);
    },
  );

  it('saves a period picked by hand as the dates picked', () => {
    expect(
      valuesToSave(
        { status: 'PUBLISHED', from: '2026-10-01', to: '2026-10-09' },
        NOW,
      ),
    ).toEqual([
      { key: 'status', value: 'PUBLISHED' },
      { key: 'from', value: '2026-10-01' },
      { key: 'to', value: '2026-10-09' },
    ]);
  });

  it('does not take a half-set period for a shortcut', () => {
    expect(valuesToSave({ from: presetRange('week', NOW).from }, NOW)).toEqual([
      { key: 'from', value: presetRange('week', NOW).from },
    ]);
  });

  it('finds the shortcut in what is saved', () => {
    expect(periodOf([{ key: 'period', value: 'twoWeeks' }])).toBe('twoWeeks');
    expect(periodOf([{ key: 'q', value: 'x' }])).toBeNull();
    expect(periodOf([{ key: 'period', value: 'decade' }])).toBeNull();
  });
});

describe('Using a saved filter', () => {
  const week = [
    { key: 'status', value: 'PUBLISHED' },
    { key: 'period', value: 'week' },
  ];

  it('turns a shortcut period into the dates it means on the day it is used', () => {
    expect(toListFilters(week, NOW)).toEqual({
      status: 'PUBLISHED',
      ...presetRange('week', NOW),
    });
    // a week later it means another week
    const later = new Date(2026, 10, 4);
    expect(toListFilters(week, later)).toEqual({
      status: 'PUBLISHED',
      ...presetRange('week', later),
    });
    expect(presetRange('week', later).from).not.toBe(
      presetRange('week', NOW).from,
    );
  });

  it('makes the address of the list with the filters applied', () => {
    expect(addressOf('/stories', [{ key: 'q', value: 'a b' }])).toBe(
      '/stories?q=a+b',
    );
    expect(addressOf('/intake', [])).toBe('/intake');
    expect(addressOf('/stories', week, NOW)).toBe(
      `/stories?status=PUBLISHED&from=${presetRange('week', NOW).from}&to=${presetRange('week', NOW).to}`,
    );
  });

  it('knows when the address holds exactly these filters, whatever the page', () => {
    const saved = [{ key: 'status', value: 'PUBLISHED' }];
    expect(isApplied(saved, new URLSearchParams('status=PUBLISHED'))).toBe(
      true,
    );
    expect(
      isApplied(saved, new URLSearchParams('status=PUBLISHED&page=3&size=25')),
    ).toBe(true);
    // another filter on top, or a different value, or none: not this one
    expect(isApplied(saved, new URLSearchParams('status=PUBLISHED&q=x'))).toBe(
      false,
    );
    expect(isApplied(saved, new URLSearchParams('status=PENDING'))).toBe(false);
    expect(isApplied(saved, new URLSearchParams(''))).toBe(false);
  });

  it('knows a shortcut period in the address by the dates it means', () => {
    const search = new URLSearchParams(toListFilters(week, NOW));
    expect(isApplied(week, search, NOW)).toBe(true);
  });
});
