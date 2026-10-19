import { describe, expect, it } from 'vitest';
import { endOfDay, formatRelative, formatShort, startOfDay } from './format';

const now = new Date('2026-10-01T12:00:00Z');

describe('formatRelative', () => {
  it('says how long ago in the language asked for', () => {
    expect(formatRelative('2026-10-01T11:48:00Z', 'en', now)).toBe(
      '12 minutes ago',
    );
    expect(formatRelative('2026-10-01T09:00:00Z', 'en', now)).toBe(
      '3 hours ago',
    );
    expect(formatRelative('2026-09-30T12:00:00Z', 'en', now)).toBe('yesterday');
    expect(formatRelative('2026-10-01T11:48:00Z', 'fr', now)).toBe(
      'il y a 12 minutes',
    );
  });

  it('says "now" for the very recent', () => {
    expect(formatRelative('2026-10-01T11:59:50Z', 'en', now)).toBe('now');
  });
});

describe('day limits', () => {
  it('turns a day into its first and last moment, and an empty one into nothing', () => {
    expect(startOfDay('2026-06-25')).toBe('2026-06-25T00:00:00.000Z');
    expect(endOfDay('2026-06-25')).toBe('2026-06-25T23:59:59.999Z');
    expect(startOfDay('')).toBeUndefined();
    expect(endOfDay('')).toBeUndefined();
  });
});

describe('formatShort', () => {
  it('writes the day, the month and the time on 24 hours', () => {
    const text = formatShort('2026-10-19T14:19:00', 'en');
    expect(text).toContain('Oct');
    expect(text).toContain('14:19');
  });
});
