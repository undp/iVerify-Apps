import { PRESETS, presetOf, presetRange, type Preset } from './date-range';

/** One filter of a saved filter, as the API gives it and takes it. */
export interface FilterValue {
  key: string;
  value: string;
}

/** The parts of an address that belong to the page, not to the filters. */
const PAGE_KEYS = ['page', 'size'];

const isPreset = (value: string): value is Preset =>
  (PRESETS as readonly string[]).includes(value);

/**
 * What to save for the filters now set on a list. Empty ones are left out. A time period that is one of the shortcuts (last
 * day, week, two weeks, month) is saved as that shortcut, so the saved filter always means "the last week" counted from
 * the day it is used; any other period is saved as the dates picked.
 */
export function valuesToSave(
  filters: Record<string, string>,
  now: Date = new Date(),
): FilterValue[] {
  const values = Object.entries(filters)
    .filter(([key, value]) => value && !['from', 'to'].includes(key))
    .map(([key, value]) => ({ key, value }));
  const { from = '', to = '' } = filters;
  const shortcut = from && to ? presetOf({ from, to }, now) : null;
  if (shortcut) values.push({ key: 'period', value: shortcut });
  else {
    if (from) values.push({ key: 'from', value: from });
    if (to) values.push({ key: 'to', value: to });
  }
  return values;
}

/** The shortcut a set of filters holds for its time period, if it holds one. */
export const periodOf = (filters: FilterValue[]): Preset | null => {
  const period = filters.find((filter) => filter.key === 'period')?.value;
  return period && isPreset(period) ? period : null;
};

/**
 * The filters as a list screen reads them from its address: a shortcut period becomes the dates it means today, since
 * the lists know dates, not shortcuts.
 */
export function toListFilters(
  filters: FilterValue[],
  now: Date = new Date(),
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const { key, value } of filters) {
    if (key === 'period') {
      if (isPreset(value)) Object.assign(result, presetRange(value, now));
    } else result[key] = value;
  }
  return result;
}

/** The address of a list with these filters applied: `/stories?status=PUBLISHED&from=...`. */
export function addressOf(
  list: string,
  filters: FilterValue[],
  now: Date = new Date(),
): string {
  const search = new URLSearchParams(toListFilters(filters, now)).toString();
  return search ? `${list}?${search}` : list;
}

/** Whether the filters in the address are exactly these, so the saved filter can show as the one in use. */
export function isApplied(
  filters: FilterValue[],
  params: URLSearchParams,
  now: Date = new Date(),
): boolean {
  const wanted = toListFilters(filters, now);
  const current = Object.fromEntries(
    [...params.entries()].filter(
      ([key, value]) => value && !PAGE_KEYS.includes(key),
    ),
  );
  const keys = Object.keys(wanted);
  return (
    keys.length === Object.keys(current).length &&
    keys.every((key) => current[key] === wanted[key])
  );
}

/** How many filters are set, as the filter button of a phone shows (the search box is not one, nor the keys in `ignore`). */
export const activeFilters = (
  filters: Record<string, string>,
  ignore: string[] = [],
): number =>
  valuesToSave(filters).filter(({ key }) => !['q', ...ignore].includes(key))
    .length;
