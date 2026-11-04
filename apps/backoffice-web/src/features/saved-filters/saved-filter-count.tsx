import type { FilterValue } from '../../lib/saved-filters';
import { useSavedFilterCount } from './use-saved-filter-count';
import type { SavedFilterScope } from './saved-filters-api';

/** The number beside a saved filter in the navigation. */
export function SavedFilterCount({
  scope,
  filters,
  className = 'ml-auto pl-2 text-xs font-semibold text-gray-500',
}: {
  scope: SavedFilterScope;
  filters: FilterValue[];
  className?: string;
}) {
  const total = useSavedFilterCount(scope, filters);
  if (total === undefined) return null;
  return <span className={className}>{total}</span>;
}
