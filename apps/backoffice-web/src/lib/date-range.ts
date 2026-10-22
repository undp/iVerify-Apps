/** The dates of a period are kept as YYYY-MM-DD, in the person's own time zone. */
export const pad = (n: number): string => String(n).padStart(2, '0');

export const toDateString = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Local midnight of a YYYY-MM-DD text, or null when it is not a real date. */
export function parseDateString(text: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return null;
  const [year, month, day] = [+match[1], +match[2], +match[3]];
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
    ? date
    : null;
}

/** The shortcuts offered above the calendar. Each is a period that ends today. */
export const PRESETS = ['day', 'week', 'twoWeeks', 'month'] as const;
export type Preset = (typeof PRESETS)[number];

/** From the day that many days (or a month) back up to today. */
export function presetRange(
  preset: Preset,
  now: Date = new Date(),
): { from: string; to: string } {
  const to = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const from = new Date(to);
  if (preset === 'day') from.setDate(from.getDate() - 1);
  else if (preset === 'week') from.setDate(from.getDate() - 7);
  else if (preset === 'twoWeeks') from.setDate(from.getDate() - 14);
  else from.setMonth(from.getMonth() - 1);
  return { from: toDateString(from), to: toDateString(to) };
}

/** Which shortcut the period is, if it is one (so it can be shown as chosen). */
export function presetOf(
  range: { from: string; to: string },
  now: Date = new Date(),
): Preset | null {
  return (
    PRESETS.find((preset) => {
      const candidate = presetRange(preset, now);
      return candidate.from === range.from && candidate.to === range.to;
    }) ?? null
  );
}

/** The weeks of a month, Monday first, each day a date (or null for the blanks before and after the month). */
export function monthWeeks(year: number, month: number): (Date | null)[][] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length: days }, (_, i) => new Date(year, month, i + 1)),
  ];
  while (cells.length % 7) cells.push(null);
  const weeks: (Date | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** The two ends in order, whichever was picked first. */
export function ordered(a: string, b: string): { from: string; to: string } {
  return a <= b ? { from: a, to: b } : { from: b, to: a };
}
