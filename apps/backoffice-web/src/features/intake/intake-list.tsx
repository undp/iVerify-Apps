import { useTranslation } from 'react-i18next';
import { DataTable } from '../../components/data-table';
import { DateRangeField } from '../../components/date-range-field';
import { RowMenu, type MenuItem } from '../../components/dropdown-menu';
import { EmptyState } from '../../components/empty-state';
import { FilterBar, SearchFilter } from '../../components/filter-bar';
import { FormField } from '../../components/form-field';
import { Pagination } from '../../components/pagination';
import { Select } from '../../components/select';
import { pageOf, useListState } from '../../hooks/use-list-state';
import { TIPLINES, type Intake } from '../../mocks/data';

/**
 * The list the Intake and the Rejected intakes screens share: the filters (search, tipline, time period), the table
 * with its row menu, and the pagination. What a row's menu offers is up to the screen.
 */
export function IntakeList({
  rows,
  menu,
}: {
  rows: Intake[];
  menu: (intake: Intake) => MenuItem[];
}) {
  const { t } = useTranslation();
  const list = useListState({
    q: '',
    tipline: '',
    from: '2026-06-25',
    to: '2026-09-25',
  });
  const { q, tipline, from, to } = list.filters;

  const matching = rows.filter(
    (intake) =>
      (!tipline || intake.tipline === tipline) &&
      (!q ||
        `${intake.id} ${intake.description}`
          .toLowerCase()
          .includes(q.toLowerCase())),
  );

  return (
    <div className="flex flex-col gap-6">
      <FilterBar>
        <SearchFilter
          label={t('intake.filters.search')}
          placeholder={t('intake.filters.searchPlaceholder')}
          value={q}
          onChange={(value) => list.setFilter('q', value)}
          className="w-64"
        />
        <FormField label={t('intake.filters.tipline')} className="w-60">
          {(control) => (
            <Select
              {...control}
              value={tipline}
              onValueChange={(value) => list.setFilter('tipline', value)}
              emptyLabel={t('intake.filters.allTiplines')}
              options={TIPLINES.map((name) => ({ value: name, label: name }))}
            />
          )}
        </FormField>
        <FormField label={t('intake.filters.period')}>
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
      </FilterBar>

      <DataTable
        label={t('intake.title')}
        rows={pageOf(matching, list.page, list.pageSize)}
        rowId={(intake) => intake.id}
        empty={
          <EmptyState
            title={t('intake.empty')}
            description={t('intake.emptyHint')}
          />
        }
        columns={[
          {
            key: 'id',
            header: t('intake.columns.id'),
            className: 'w-40',
            cell: (intake) => intake.id,
          },
          {
            key: 'description',
            header: t('intake.columns.description'),
            cell: (intake) => (
              <span className="line-clamp-3 max-w-md text-[13px] leading-[1.3]">
                {intake.description}
              </span>
            ),
          },
          {
            key: 'tipline',
            header: t('intake.columns.tipline'),
            className: 'w-36',
            cell: (intake) => <b className="font-semibold">{intake.tipline}</b>,
          },
          {
            key: 'time',
            header: t('intake.columns.time'),
            className: 'w-44',
            cell: (intake) => (
              <div className="flex flex-col">
                <span>{intake.time}</span>
                <span className="text-[13px] text-text-subtle">
                  {intake.ago}
                </span>
              </div>
            ),
          },
          {
            key: 'action',
            header: t('intake.columns.action'),
            className: 'w-24 text-right',
            cell: (intake) => <RowMenu name={intake.id} items={menu(intake)} />,
          },
        ]}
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
