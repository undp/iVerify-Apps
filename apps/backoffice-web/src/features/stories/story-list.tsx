import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import {
  useAssignableUsers,
  useCategories,
  useVerdicts,
} from '../../api/lookups';
import { useAuth } from '../../auth/auth-context';
import {
  CategoryChip,
  StatusBadge,
  type StoryStatus,
} from '../../components/badge';
import { DataTable, type Column } from '../../components/data-table';
import { RowMenu, type MenuItem } from '../../components/dropdown-menu';
import { EmptyState } from '../../components/empty-state';
import { DateRangeField } from '../../components/date-range-field';
import { FilterBar, SearchFilter } from '../../components/filter-bar';
import { activeFilters } from '../../lib/saved-filters';
import { isSensitive, STORY_FLAG_NAMES } from '../../lib/story-flags';
import { FormField } from '../../components/form-field';
import { Pagination } from '../../components/pagination';
import { QueryError } from '../../components/query-error';
import { Select } from '../../components/select';
import { StoryFlags } from '../../components/story-flags';
import { VerdictLabel } from '../../components/verdict-badge';
import { useListState } from '../../hooks/use-list-state';
import { isReassignable } from './assignment';
import { personOption } from '../../components/person-option';
import { LockedAssignee } from './locked-assignee';
import { SaveFilterButton } from '../saved-filters/save-filter-button';
import { CHANNELS } from '../intake/intake-api';
import { useChannelLabel } from '../intake/use-channel-label';
import {
  statusOf,
  useStories,
  useStoryActions,
  useStoryTags,
  type StoryItem,
} from './stories-api';

/** The statuses the list can be filtered by; a story taken off the website counts as waiting for final approval. */
const STATUSES: StoryStatus[] = [
  'pending',
  'in_progress',
  'ready_for_review',
  'final_approval',
  'published',
];

/**
 * The list the Stories and the Archived stories screens share. Stories has an assignee filter and a drop-down in
 * each row to give the story to someone (for those who may); the archive has neither and a row menu with Restore
 * instead.
 * Filters: search, status, category, verdict, the tipline the story came through, the tag, the assignee and the time
 * period (when the story was created; among the published ones, when it was published, and the field then says so).
 */
export function StoryList({
  archived,
  menu,
}: {
  archived: boolean;
  menu?: (story: StoryItem) => MenuItem[];
}) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const list = useListState({
    q: '',
    status: '',
    category: '',
    verdict: '',
    channel: '',
    tag: '',
    flag: '',
    assignee: '',
    from: '',
    to: '',
  });
  const {
    q,
    status,
    category,
    verdict,
    channel,
    tag,
    flag,
    assignee,
    from,
    to,
  } = list.filters;
  const channelLabel = useChannelLabel();
  const stories = useStories({
    archived,
    search: q,
    status: status as StoryStatus | '',
    categoryId: category,
    verdictId: verdict,
    channel,
    tag,
    flag,
    assigneeId: assignee,
    from,
    to,
    page: list.page,
    pageSize: list.pageSize,
  });
  const categories = useCategories();
  const tagsInUse = useStoryTags();
  const verdicts = useVerdicts();
  // The list of people is only for those who may give a story to someone, and is what the assignee filter offers
  const people = useAssignableUsers({ enabled: can('story.assign') });
  // A sensitive story can only be given to someone who may handle sensitive stories
  const sensitivePeople = useAssignableUsers({
    enabled: can('story.assign'),
    sensitive: true,
  });
  const { assign } = useStoryActions();

  const categoryName = (id: string | null | undefined) =>
    categories.data?.find((item) => item.id === id)?.name;
  const verdictOf = (id: string | null | undefined) =>
    verdicts.data?.find((item) => item.id === id);
  const canAssign = !archived && can('story.assign');
  // Without the permission to see every story, the list is only what has been given to the person: when it is empty
  // and nothing is filtered, that is what to say (the usual "no match" would send them looking for a filter)
  const ownStoriesOnly =
    !archived &&
    !can('story.view_all') &&
    !Object.values(list.filters).some(Boolean);
  // The person who has the story is always in the list, so the box shows who it is, also when they could no longer be given it
  const assigneeOptions = (story: StoryItem) => {
    const pool = isSensitive(story) ? sensitivePeople.data : people.data;
    const options = (pool ?? []).map(personOption);
    const current = story.assignee;
    if (current && !options.some((option) => option.value === current.id)) {
      options.unshift({
        value: current.id,
        label: current.name,
        avatar: { src: null },
      });
    }
    return options;
  };

  const columns: Column<StoryItem>[] = [
    {
      key: 'id',
      header: t('stories.columns.id'),
      className: 'w-40',
      cell: (story) => (
        <Link
          to={`/stories/${story.storyId}`}
          className="text-xs whitespace-nowrap text-primary hover:underline"
        >
          {story.storyId}
        </Link>
      ),
    },
    {
      key: 'title',
      header: t('stories.columns.title'),
      cell: (story) => (
        <span className="flex flex-col gap-1">
          <span
            className="line-clamp-2 text-[13px] leading-[1.3]"
            title={story.title}
          >
            {story.title}
          </span>
          <StoryFlags flags={story.flags} />
          {story.tags.length > 0 && (
            <span className="flex flex-wrap gap-1">
              {story.tags.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => list.setFilter('tag', name)}
                  className="rounded-full bg-ui-blue-soft px-2 text-[11px] leading-4 text-ui-blue hover:bg-azure-100"
                >
                  {name}
                </button>
              ))}
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'category',
      header: t('stories.columns.category'),
      className: 'w-40',
      cell: (story) => {
        const name = categoryName(story.categoryId);
        return name ? (
          <CategoryChip>{name}</CategoryChip>
        ) : (
          <span className="text-text-subtle">–</span>
        );
      },
    },
    {
      key: 'status',
      header: t('stories.columns.status'),
      className: 'w-40 text-center',
      cell: (story) => (
        <StatusBadge status={statusOf(story)}>
          {t(`stories.status.${statusOf(story)}`)}
        </StatusBadge>
      ),
    },
    {
      key: 'assignee',
      header: t('stories.columns.assignee'),
      className: 'w-60',
      cell: (story) =>
        canAssign && !isReassignable(story) ? (
          // published or taken off the site: it cannot be given to anyone now, and the row says so
          <LockedAssignee name={story.assignee?.name} />
        ) : canAssign ? (
          <Select
            aria-label={t('stories.assignTo', { id: story.storyId })}
            className="h-8 w-48 text-[13px]"
            value={story.assignee?.id ?? ''}
            placeholder={t('stories.unassigned')}
            disabled={assign.isPending}
            onValueChange={(userId) =>
              userId && assign.mutate({ id: story.id, userId })
            }
            options={assigneeOptions(story)}
          />
        ) : (
          <span className="block truncate">
            {story.assignee?.name ?? t('stories.unassigned')}
          </span>
        ),
    },
    {
      key: 'verdict',
      header: t('stories.columns.verdict'),
      className: 'w-40',
      cell: (story) => (
        <VerdictLabel
          verdict={verdictOf(story.verdictId)}
          fallback={t('stories.notRated')}
        />
      ),
    },
  ];
  if (menu) {
    columns.push({
      key: 'action',
      header: t('stories.columns.action'),
      className: 'w-20 text-right',
      cell: (story) => {
        const items = menu(story);
        return items.length ? (
          <RowMenu name={story.storyId} items={items} />
        ) : null;
      },
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <FilterBar
          fill
          active={activeFilters(list.filters)}
          onClear={
            Object.values(list.filters).some(Boolean) ? list.clear : undefined
          }
          search={
            <SearchFilter
              label={t('stories.filters.search')}
              placeholder={t('stories.filters.searchPlaceholder')}
              value={q}
              onChange={(value) => list.setFilter('q', value)}
              className="w-60"
            />
          }
          actions={
            !archived ? (
              <SaveFilterButton scope="STORY" filters={list.filters} />
            ) : undefined
          }
        >
          {!archived && (
            <FormField label={t('stories.filters.status')} className="w-60">
              {(control) => (
                <Select
                  {...control}
                  value={status}
                  onValueChange={(value) => list.setFilter('status', value)}
                  emptyLabel={t('stories.filters.allStatuses')}
                  options={STATUSES.map((name) => ({
                    value: name,
                    label: t(`stories.status.${name}`),
                  }))}
                />
              )}
            </FormField>
          )}
          <FormField label={t('stories.filters.category')} className="w-60">
            {(control) => (
              <Select
                {...control}
                value={category}
                onValueChange={(value) => list.setFilter('category', value)}
                emptyLabel={t('stories.filters.allCategories')}
                options={(categories.data ?? []).map((item) => ({
                  value: item.id,
                  label: item.name,
                }))}
              />
            )}
          </FormField>
          <FormField label={t('stories.filters.verdict')} className="w-60">
            {(control) => (
              <Select
                {...control}
                value={verdict}
                onValueChange={(value) => list.setFilter('verdict', value)}
                emptyLabel={t('stories.filters.allVerdicts')}
                options={(verdicts.data ?? []).map((item) => ({
                  value: item.id,
                  label: item.name,
                }))}
              />
            )}
          </FormField>
          <FormField label={t('stories.filters.tipline')} className="w-60">
            {(control) => (
              <Select
                {...control}
                value={channel}
                onValueChange={(value) => list.setFilter('channel', value)}
                emptyLabel={t('stories.filters.allTiplines')}
                options={CHANNELS.map((name) => ({
                  value: name,
                  label: channelLabel(name),
                }))}
              />
            )}
          </FormField>
          <FormField label={t('stories.filters.tag')} className="w-60">
            {(control) => (
              <Select
                {...control}
                value={tag}
                onValueChange={(value) => list.setFilter('tag', value)}
                emptyLabel={t('stories.filters.allTags')}
                options={(tagsInUse.data ?? []).map((item) => ({
                  value: item.tag,
                  label: item.tag,
                }))}
              />
            )}
          </FormField>
          <FormField label={t('stories.filters.flag')} className="w-60">
            {(control) => (
              <Select
                {...control}
                value={flag}
                onValueChange={(value) => list.setFilter('flag', value)}
                emptyLabel={t('stories.filters.allFlags')}
                options={STORY_FLAG_NAMES.map((name) => ({
                  value: name.toLowerCase(),
                  label: t(`stories.flags.${name}`),
                }))}
              />
            )}
          </FormField>
          {!archived && can('story.assign') && (
            <FormField label={t('stories.filters.assignee')} className="w-60">
              {(control) => (
                <Select
                  {...control}
                  value={assignee}
                  onValueChange={(value) => list.setFilter('assignee', value)}
                  emptyLabel={t('stories.filters.allAssignees')}
                  options={(people.data ?? []).map(personOption)}
                />
              )}
            </FormField>
          )}
          <FormField
            // The API goes by the publishing date among the published stories, so the field says which date it is
            label={t(
              status === 'published'
                ? 'stories.filters.publishedPeriod'
                : 'stories.filters.period',
            )}
          >
            {(control) => (
              <DateRangeField
                id={control.id}
                value={{ from, to }}
                onChange={(range) =>
                  list.setFilters({ from: range.from, to: range.to })
                }
              />
            )}
          </FormField>
        </FilterBar>
      </div>
      {stories.isError && !stories.data ? (
        <QueryError
          error={stories.error}
          onRetry={() => void stories.refetch()}
        />
      ) : (
        <>
          <DataTable
            label={t(archived ? 'archived.title' : 'stories.title')}
            rows={stories.data?.items ?? []}
            rowId={(story) => story.id}
            columns={columns}
            fixed
            minWidth="min-w-[72rem]"
            loading={stories.isPending}
            empty={
              ownStoriesOnly ? (
                <EmptyState
                  title={t('stories.emptyAssigned')}
                  description={t('stories.emptyAssignedHint')}
                />
              ) : (
                <EmptyState
                  title={t('stories.empty')}
                  description={t('stories.emptyHint')}
                />
              )
            }
          />
          <Pagination
            page={list.page}
            pageSize={list.pageSize}
            total={stories.data?.total ?? 0}
            onPageChange={list.setPage}
            onPageSizeChange={list.setPageSize}
          />
        </>
      )}
    </div>
  );
}
