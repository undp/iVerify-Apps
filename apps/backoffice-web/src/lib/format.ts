/** English is written the way the design has it, day first and on 24 hours ("1 Oct 2026, 11:48"), not as in the US. */
const localeOf = (language: string): string =>
  language === 'en' ? 'en-GB' : language;

/** A date and time as people of the language write it: "1 Oct 2026, 11:48". */
/** A date without the time, such as 12 Mar 2026. */
export function formatDate(value: string | Date, language: string): string {
  return new Intl.DateTimeFormat(localeOf(language), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

export function formatDateTime(value: string | Date, language: string): string {
  return new Intl.DateTimeFormat(localeOf(language), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

/** A short date and time for a narrow place, 24 hours: "19 Oct, 14:19". */
export function formatShort(value: string | Date, language: string): string {
  return new Intl.DateTimeFormat(localeOf(language), {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(value));
}

const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];

/** How long ago, in words of the language: "12 minutes ago", "yesterday". */
export function formatRelative(
  value: string | Date,
  language: string,
  now: Date = new Date(),
): string {
  const seconds = Math.round(
    (new Date(value).getTime() - now.getTime()) / 1000,
  );
  const formatter = new Intl.RelativeTimeFormat(language, { numeric: 'auto' });
  for (const [unit, size] of STEPS) {
    if (Math.abs(seconds) >= size) {
      return formatter.format(Math.round(seconds / size), unit);
    }
  }
  return formatter.format(0, 'second');
}

/** The first and the last moment of a day written YYYY-MM-DD, for a "from" and a "to" filter. */
export const startOfDay = (day: string): string | undefined =>
  day ? `${day}T00:00:00.000Z` : undefined;
export const endOfDay = (day: string): string | undefined =>
  day ? `${day}T23:59:59.999Z` : undefined;
