import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { useCategories, useVerdicts } from '../../api/lookups';
import { useAuth } from '../../auth/auth-context';
import { StatusBadge } from '../../components/badge';
import { DataTable } from '../../components/data-table';
import { EmptyState } from '../../components/empty-state';
import { FormField } from '../../components/form-field';
import { QueryError } from '../../components/query-error';
import { Select } from '../../components/select';
import { StatCard } from '../../components/stat-card';
import { VerdictLabel } from '../../components/verdict-badge';
import { graphql } from '../../gql';
import { execute } from '../../graphql/execute';
import { formatRelative } from '../../lib/format';
import {
  DEFAULT_PERIOD,
  isPeriod,
  PERIODS,
  periodStart,
} from '../../lib/period';
import { statusOf, useStories, useStoryCounts } from '../stories/stories-api';

const NewIntakesDocument = graphql(`
  query NewIntakeCount {
    intakes(filter: { state: NEW }, page: { limit: 1 }) {
      total
    }
  }
`);

/**
 * The start page: the four counters and the stories updated last (design frame "Dashboard"). The period picker
 * (kept in the address) sets how far back the published count goes; the others are how things stand now.
 */
export function DashboardPage() {
  const { t, i18n } = useTranslation();
  const { user, can } = useAuth();
  const language = i18n.resolvedLanguage ?? 'en';
  const [params, setParams] = useSearchParams();
  const asked = params.get('period');
  const period = isPeriod(asked) ? asked : DEFAULT_PERIOD;
  // What the role allows decides what there is to show: the story counts and the list need story.view, the new intakes
  // intake.view. A role with neither still gets a page, with a word on where to start
  const seesStories = can('story.view');
  const seesIntake = can('intake.view');
  const counts = useStoryCounts({
    from: periodStart(period),
    enabled: seesStories,
  });
  const intakes = useQuery({
    queryKey: ['intake-count'],
    queryFn: () => execute(NewIntakesDocument),
    enabled: seesIntake,
  });
  const stories = useStories(
    {
      archived: false,
      search: '',
      status: '',
      categoryId: '',
      assigneeId: '',
      from: '',
      to: '',
      updatedFirst: true,
      page: 1,
      pageSize: 6,
    },
    { enabled: seesStories },
  );
  const categories = useCategories();
  const verdicts = useVerdicts();
  const first = user?.name.split(' ')[0] ?? '';
  // Where to start, from what the person may do (not from the name of their role, which the admins can change). The line
  // names a menu, so it is only chosen when the person has that menu
  const start =
    can('intake.manage') && seesIntake
      ? 'intake'
      : seesStories && can('story.assign')
        ? 'assign'
        : seesStories && can('story.review')
          ? 'review'
          : seesStories && can('story.edit')
            ? 'work'
            : null;

  const recent = stories.data?.items ?? [];
  const value = (n: number | undefined) => n ?? '–';

  return (
    <div className="flex flex-col gap-10">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="flex min-w-0 flex-col gap-2">
          <h1 className="text-page-title font-bold tracking-tight text-ink-soft">
            {seesStories ? t(`dashboard.title.${period}`) : t('nav.dashboard')}
          </h1>
          <p className="text-[17px] text-ink-soft">
            {t(seesStories ? 'dashboard.greeting' : 'dashboard.greetingPlain', {
              name: first,
            })}
          </p>
          {start && (
            <p className="text-[15px] text-text-muted">
              {t(`dashboard.start.${start}`)}
            </p>
          )}
        </div>
        {seesStories && (
          <FormField
            label={t('dashboard.period')}
            className="w-full shrink-0 sm:w-60"
          >
            {(control) => (
              <Select
                {...control}
                value={period}
                onValueChange={(value) =>
                  setParams(
                    (current) => {
                      const next = new URLSearchParams(current);
                      next.set('period', value);
                      return next;
                    },
                    { replace: true },
                  )
                }
                options={PERIODS.map((value) => ({
                  value,
                  label: t(`dashboard.periods.${value}`),
                }))}
              />
            )}
          </FormField>
        )}
      </header>

      {!seesStories && !seesIntake ? (
        <EmptyState
          title={t('dashboard.nothing.title')}
          description={t('dashboard.nothing.body')}
        />
      ) : seesStories && counts.isError ? (
        <QueryError
          error={counts.error}
          onRetry={() => void counts.refetch()}
        />
      ) : (
        <div className="grid grid-cols-2 gap-6 xl:grid-cols-4">
          {seesIntake && (
            <StatCard
              tint="pending"
              label={t('dashboard.stats.pending')}
              value={value(intakes.data?.intakes.total)}
              caption={t('dashboard.stats.pendingCaption')}
            />
          )}
          {seesStories && (
            <>
              <StatCard
                tint="progress"
                label={t('dashboard.stats.progress')}
                value={value(
                  counts.data && counts.data.pending + counts.data.inProgress,
                )}
                caption={t('dashboard.stats.progressCaption')}
              />
              <StatCard
                tint="review"
                label={t('dashboard.stats.review')}
                value={value(counts.data?.readyForReview)}
                caption={t('dashboard.stats.reviewCaption')}
              />
              <StatCard
                tint="published"
                label={t('dashboard.stats.published')}
                value={value(counts.data?.published)}
                caption={t(`dashboard.stats.publishedCaption.${period}`)}
              />
            </>
          )}
        </div>
      )}

      {seesStories && (
        <section aria-labelledby="recent" className="flex flex-col gap-5">
          <div className="flex items-center justify-between">
            <h2 id="recent" className="text-xl font-semibold text-ink-soft">
              {t('dashboard.recent')}
            </h2>
            <Link
              to="/stories"
              className="text-[15px] font-medium text-primary hover:underline"
            >
              {t('dashboard.viewAll')}
            </Link>
          </div>
          {stories.isError && !stories.data ? (
            <QueryError
              error={stories.error}
              onRetry={() => void stories.refetch()}
            />
          ) : (
            <DataTable
              label={t('dashboard.recent')}
              rows={recent}
              rowId={(story) => story.id}
              loading={stories.isPending}
              loadingRows={4}
              empty={<EmptyState title={t('stories.empty')} />}
              columns={[
                {
                  key: 'story',
                  header: t('dashboard.columns.story'),
                  cell: (story) => (
                    <div className="flex flex-col gap-0.5">
                      <Link
                        to={`/stories/${story.storyId}`}
                        className="text-[15px] font-medium text-text hover:text-primary"
                      >
                        {story.title}
                      </Link>
                      <span className="text-[13px] text-text-muted">
                        {story.storyId}
                        {categories.data?.find(
                          (item) => item.id === story.categoryId,
                        )
                          ? ` · ${categories.data.find((item) => item.id === story.categoryId)?.name}`
                          : ''}
                      </span>
                    </div>
                  ),
                },
                {
                  key: 'status',
                  header: t('dashboard.columns.status'),
                  cell: (story) => (
                    <StatusBadge status={statusOf(story)}>
                      {t(`stories.status.${statusOf(story)}`)}
                    </StatusBadge>
                  ),
                },
                {
                  key: 'verdict',
                  header: t('dashboard.columns.verdict'),
                  cell: (story) => (
                    <VerdictLabel
                      verdict={verdicts.data?.find(
                        (item) => item.id === story.verdictId,
                      )}
                      fallback={t('stories.notRated')}
                    />
                  ),
                },
                {
                  key: 'assignee',
                  header: t('dashboard.columns.assignee'),
                  cell: (story) =>
                    story.assignee?.name ?? t('stories.unassigned'),
                },
                {
                  key: 'updated',
                  header: t('dashboard.columns.updated'),
                  cell: (story) => formatRelative(story.updatedAt, language),
                },
              ]}
            />
          )}
        </section>
      )}
    </div>
  );
}
