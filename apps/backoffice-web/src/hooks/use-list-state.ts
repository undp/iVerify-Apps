import { useSearchParams } from 'react-router';

/**
 * The state of a list screen (what is typed in the search box, the filters, the page and the page size) lives in
 * the address, so a list can be shared, reloaded and reached again with the back button. `defaults` names the
 * filters and gives what each is when nothing is chosen.
 */
export function useListState<Filters extends Record<string, string>>(
  defaults: Filters,
) {
  const [params, setParams] = useSearchParams();

  const filters = Object.fromEntries(
    Object.entries(defaults).map(([key, fallback]) => [
      key,
      params.get(key) ?? fallback,
    ]),
  ) as Filters;
  const page = Math.max(1, Number(params.get('page')) || 1);
  const pageSize = Number(params.get('size')) || 10;

  const change = (updates: Record<string, string | null>) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(updates)) {
          if (value === null || value === '') next.delete(key);
          else next.set(key, value);
        }
        return next;
      },
      { replace: true },
    );

  return {
    filters,
    page,
    pageSize,
    /** Changing a filter goes back to the first page */
    setFilter: (key: keyof Filters & string, value: string) =>
      change({ [key]: value, page: null }),
    /** Several filters at once: separate calls in one event would each start from the same address */
    setFilters: (values: Record<string, string>) =>
      change({ ...values, page: null }),
    /** Takes every filter and the search off, and goes back to the first page */
    clear: () =>
      change({
        ...Object.fromEntries(Object.keys(defaults).map((key) => [key, null])),
        page: null,
      }),
    setPage: (next: number) =>
      change({ page: next === 1 ? null : String(next) }),
    setPageSize: (next: number) =>
      change({ size: next === 10 ? null : String(next), page: null }),
  };
}

/** The rows of one page. */
export const pageOf = <Row>(
  rows: Row[],
  page: number,
  pageSize: number,
): Row[] => rows.slice((page - 1) * pageSize, page * pageSize);
