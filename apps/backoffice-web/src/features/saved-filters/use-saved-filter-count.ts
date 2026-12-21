import { useAuth } from '../../auth/auth-context';
import type { StoryStatus } from '../../components/badge';
import { toListFilters, type FilterValue } from '../../lib/saved-filters';
import { useIntakes } from '../intake/intake-api';
import { useStories } from '../stories/stories-api';
import type { SavedFilterScope } from './saved-filters-api';

/**
 * How many rows the list shows when a saved filter is applied: the live stories or the new intakes that match. Asked
 * with a page of one row, which still gives the total, and kept roughly current like the counts beside Intake and Stories.
 */
export function useSavedFilterCount(
  scope: SavedFilterScope,
  filters: FilterValue[],
): number | undefined {
  const { can } = useAuth();
  const list = toListFilters(filters);
  const options = { refetchInterval: 60_000 };
  const stories = useStories(
    {
      archived: false,
      search: list.q ?? '',
      status: (list.status ?? '') as StoryStatus | '',
      categoryId: list.category ?? '',
      assigneeId: list.assignee ?? '',
      verdictId: list.verdict ?? '',
      channel: list.channel ?? '',
      tag: list.tag ?? '',
      flag: list.flag ?? '',
      from: list.from ?? '',
      to: list.to ?? '',
      page: 1,
      pageSize: 1,
    },
    { ...options, enabled: scope === 'STORY' && can('story.view') },
  );
  const intakes = useIntakes(
    {
      state: 'NEW',
      search: list.q ?? '',
      channel: list.channel ?? '',
      from: list.from ?? '',
      to: list.to ?? '',
      page: 1,
      pageSize: 1,
    },
    { ...options, enabled: scope === 'INTAKE' && can('intake.view') },
  );
  return scope === 'STORY' ? stories.data?.total : intakes.data?.total;
}
