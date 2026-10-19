import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { CategoryChip, StatusBadge } from '../../components/badge';
import { DataTable, type Column } from '../../components/data-table';
import { DateRangeField } from '../../components/date-range-field';
import { RowMenu, type MenuItem } from '../../components/dropdown-menu';
import { EmptyState } from '../../components/empty-state';
import { FilterBar, SearchFilter } from '../../components/filter-bar';
import { FormField } from '../../components/form-field';
import { Pagination } from '../../components/pagination';
import { Select } from '../../components/select';
import { VerdictBadge } from '../../components/verdict-badge';
import { pageOf, useListState } from '../../hooks/use-list-state';
import { ASSIGNEES, CATEGORY_NAMES, type StorySummary } from '../../mocks/data';

/**
 * The list the Stories and the Archived stories screens share. Stories has an assignee filter, a time period and a
 * drop-down in each row to give the story to someone; the archive has neither and a row menu with Restore instead.
 */
export function StoryList({
  rows,
  mode,
  menu,
  onAssign,
}: {
  rows: StorySummary[];
  mode: 'active' | 'archive';
  menu?: (story: StorySummary) => MenuItem[];
  onAssign?: (story: StorySummary, assignee: string) => void;
}) {
  const { t } = useTranslation();
  const list = useListState({
    q: '',
    category: '',
    assignee: '',
    from: '2026-06-25',
    to: '2026-09-25',
  });
  const { q, category, assignee, from, to } = list.filters;

  const matching = rows.filter(
    (story) =>
      (!category || story.category === category) &&
      (!assignee || story.assignee === assignee) &&
      (!q ||
        `${story.id} ${story.title}`.toLowerCase().includes(q.toLowerCase())),
  );

  const columns: Column<StorySummary>[] = [
    {
      key: 'id',
      header: t('stories.columns.id'),
      className: 'w-44',
      cell: (story) => (
        <Link
          to={`/stories/${story.id}`}
          className="text-primary hover:underline"
        >
          {story.id}
        </Link>
      ),
    },
    {
      key: 'title',
      header: t('stories.columns.title'),
      className: 'w-52',
      cell: (story) => (
        <span className="text-[13px] leading-[1.3]">{story.title}</span>
      ),
    },
    {
      key: 'category',
      header: t('stories.columns.category'),
      cell: (story) => <CategoryChip>{story.category}</CategoryChip>,
    },
    {
      key: 'status',
      header: t('stories.columns.status'),
      className: 'text-center',
      cell: (story) => (
        <StatusBadge status={story.status}>
          {t(`stories.status.${story.status}`)}
        </StatusBadge>
      ),
    },
    {
      key: 'assignee',
      header: t('stories.columns.assignee'),
      cell: (story) =>
        mode === 'active' ? (
          <Select
            aria-label={t('stories.assignTo', { id: story.id })}
            className="h-8 w-44 text-[13px]"
            value={story.assignee ?? ''}
            placeholder={t('stories.unassigned')}
            onValueChange={(value) => onAssign?.(story, value)}
            options={ASSIGNEES.map((name) => ({ value: name, label: name }))}
          />
        ) : (
          (story.assignee ?? t('stories.unassigned'))
        ),
    },
    {
      key: 'verdict',
      header: t('stories.columns.verdict'),
      cell: (story) => (
        <VerdictBadge kind={story.verdict}>
          {story.verdict
            ? t(`stories.verdict.${story.verdict}`)
            : t('stories.notRated')}
        </VerdictBadge>
      ),
    },
  ];
  if (menu) {
    columns.push({
      key: 'action',
      header: t('stories.columns.action'),
      className: 'w-20 text-right',
      cell: (story) => <RowMenu name={story.id} items={menu(story)} />,
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <FilterBar>
        <SearchFilter
          label={t('stories.filters.search')}
          placeholder={t('stories.filters.searchPlaceholder')}
          value={q}
          onChange={(value) => list.setFilter('q', value)}
          className="w-60"
        />
        <FormField label={t('stories.filters.category')} className="w-60">
          {(control) => (
            <Select
              {...control}
              value={category}
              onValueChange={(value) => list.setFilter('category', value)}
              emptyLabel={t('stories.filters.allCategories')}
              options={CATEGORY_NAMES.map((name) => ({
                value: name,
                label: name,
              }))}
            />
          )}
        </FormField>
        {mode === 'active' && (
          <>
            <FormField label={t('stories.filters.assignee')} className="w-60">
              {(control) => (
                <Select
                  {...control}
                  value={assignee}
                  onValueChange={(value) => list.setFilter('assignee', value)}
                  emptyLabel={t('stories.filters.allAssignees')}
                  options={ASSIGNEES.map((name) => ({
                    value: name,
                    label: name,
                  }))}
                />
              )}
            </FormField>
            <FormField label={t('stories.filters.period')}>
              {(control) => (
                <DateRangeField
                  id={control.id}
                  value={{ from, to }}
                  onChange={(range) => {
                    list.setFilter('from', range.from);
                    list.setFilter('to', range.to);
                  }}
                />
              )}
            </FormField>
          </>
        )}
      </FilterBar>
      <DataTable
        label={t(mode === 'active' ? 'stories.title' : 'archived.title')}
        rows={pageOf(matching, list.page, list.pageSize)}
        rowId={(story) => story.id}
        columns={columns}
        empty={
          <EmptyState
            title={t('stories.empty')}
            description={t('stories.emptyHint')}
          />
        }
      />
      <Pagination
        page={list.page}
        pageSize={list.pageSize}
        total={matching.length}
        onPageChange={list.setPage}
        onPageSizeChange={list.setPageSize}
      />
    </div>
  );
}
