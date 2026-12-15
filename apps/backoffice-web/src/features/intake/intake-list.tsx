import { useTranslation } from 'react-i18next';
import { DataTable } from '../../components/data-table';
import { DateRangeField } from '../../components/date-range-field';
import { RowMenu, type MenuItem } from '../../components/dropdown-menu';
import { EmptyState } from '../../components/empty-state';
import { FilterBar, SearchFilter } from '../../components/filter-bar';
import { activeFilters } from '../../lib/saved-filters';
import { FormField } from '../../components/form-field';
import { Pagination } from '../../components/pagination';
import { QueryError } from '../../components/query-error';
import { Select } from '../../components/select';
import { useListState } from '../../hooks/use-list-state';
import { SaveFilterButton } from '../saved-filters/save-filter-button';
import { formatDateTime, formatRelative } from '../../lib/format';
import { NoDescription } from './attachment-note';
import { CHANNELS, useIntakes, type IntakeItem } from './intake-api';
import { useChannelLabel } from './use-channel-label';

/**
 * The list the Intake and the Rejected intakes screens share: the filters (search, tipline, time period), the table
 * with its row menu, and the pagination. `state` says which intakes it lists; what a row's menu offers is up to the
 * screen.
 */
export function IntakeList({
  state,
  menu,
  onOpen,
}: {
  state: 'NEW' | 'REJECTED';
  menu: (intake: IntakeItem) => MenuItem[];
  /** Opens the intake of a row that is clicked or tapped, or whose ID button is pressed; without it the rows do nothing */
  onOpen?: (intake: IntakeItem) => void;
}) {
  const { t, i18n } = useTranslation();
  const channelLabel = useChannelLabel();
  const list = useListState({ q: '', channel: '', from: '', to: '' });
  const { q, channel, from, to } = list.filters;
  const intakes = useIntakes({
    state,
    search: q,
    channel,
    from,
    to,
    page: list.page,
    pageSize: list.pageSize,
  });
  const language = i18n.resolvedLanguage ?? 'en';

  return (
    <div className="flex flex-col gap-6">
      <FilterBar
        fill
        active={activeFilters(list.filters, ['state'])}
        onClear={
          Object.values(list.filters).some(Boolean) ? list.clear : undefined
        }
        search={
          <SearchFilter
            label={t('intake.filters.search')}
            placeholder={t('intake.filters.searchPlaceholder')}
            value={q}
            onChange={(value) => list.setFilter('q', value)}
            className="w-64"
          />
        }
        actions={
          state === 'NEW' ? (
            <SaveFilterButton scope="INTAKE" filters={list.filters} />
          ) : undefined
        }
      >
        <FormField label={t('intake.filters.tipline')} className="w-60">
          {(control) => (
            <Select
              {...control}
              value={channel}
              onValueChange={(value) => list.setFilter('channel', value)}
              emptyLabel={t('intake.filters.allTiplines')}
              options={CHANNELS.map((name) => ({
                value: name,
                label: channelLabel(name),
              }))}
            />
          )}
        </FormField>
        <FormField label={t('intake.filters.period')}>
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

      {intakes.isError && !intakes.data ? (
        <QueryError
          error={intakes.error}
          onRetry={() => void intakes.refetch()}
        />
      ) : (
        <>
          <DataTable
            label={t(state === 'NEW' ? 'intake.title' : 'rejected.title')}
            rows={intakes.data?.items ?? []}
            rowId={(intake) => intake.id}
            loading={intakes.isPending}
            onRowClick={onOpen}
            fixed
            minWidth="min-w-[56rem]"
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
                className: 'w-52',
                cell: (intake) =>
                  onOpen ? (
                    // A button for the keyboard and screen readers; a click anywhere in the row does the same for the mouse
                    <button
                      type="button"
                      aria-label={t('intake.openRow', { id: intake.intakeId })}
                      onClick={() => onOpen(intake)}
                      className="rounded-sm whitespace-nowrap text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      {intake.intakeId}
                    </button>
                  ) : (
                    <span className="whitespace-nowrap">{intake.intakeId}</span>
                  ),
              },
              {
                key: 'description',
                header: t('intake.columns.description'),
                cell: (intake) => (
                  <span className="line-clamp-3 max-w-md text-[13px] leading-[1.3]">
                    {intake.title ? (
                      <b className="font-semibold">{intake.title}. </b>
                    ) : null}
                    {intake.description || (
                      <NoDescription
                        kinds={intake.attachmentKinds}
                        url={intake.url}
                      />
                    )}
                  </span>
                ),
              },
              {
                key: 'channel',
                header: t('intake.columns.tipline'),
                className: 'w-36',
                cell: (intake) => (
                  <b className="font-semibold">
                    {channelLabel(intake.channel)}
                  </b>
                ),
              },
              {
                key: 'time',
                header: t('intake.columns.time'),
                className: 'w-44',
                cell: (intake) => (
                  <div className="flex flex-col">
                    <span>{formatDateTime(intake.receivedAt, language)}</span>
                    <span className="text-[13px] text-text-subtle">
                      {formatRelative(intake.receivedAt, language)}
                    </span>
                  </div>
                ),
              },
              {
                key: 'action',
                header: t('intake.columns.action'),
                className: 'w-24 text-right',
                cell: (intake) => {
                  const items = menu(intake);
                  return items.length ? (
                    <RowMenu name={intake.intakeId} items={items} />
                  ) : null;
                },
              },
            ]}
          />
          <Pagination
            page={list.page}
            pageSize={list.pageSize}
            total={intakes.data?.total ?? 0}
            onPageChange={list.setPage}
            onPageSizeChange={list.setPageSize}
          />
        </>
      )}
    </div>
  );
}
