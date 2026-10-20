/** The periods the Dashboard can count over. */
export const PERIODS = ['today', 'week', 'month', 'year'] as const;
export type Period = (typeof PERIODS)[number];

export const DEFAULT_PERIOD: Period = 'week';

export const isPeriod = (value: string | null): value is Period =>
  (PERIODS as readonly string[]).includes(value ?? '');

/**
 * When the period began, as a time the API understands: midnight today, the Monday of this week, the first of this
 * month or of this year, in the person's own time zone. It runs up to now, so there is no end.
 */
export function periodStart(period: Period, now: Date = new Date()): string {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === 'week') {
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  } else if (period === 'month') {
    start.setDate(1);
  } else if (period === 'year') {
    start.setMonth(0, 1);
  }
  return start.toISOString();
}
