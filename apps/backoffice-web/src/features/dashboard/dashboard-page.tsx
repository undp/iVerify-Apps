import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useAuth } from '../../auth/auth-context';
import { StatusBadge } from '../../components/badge';
import { DataTable } from '../../components/data-table';
import { FormField } from '../../components/form-field';
import { Select } from '../../components/select';
import { StatCard } from '../../components/stat-card';
import { VerdictBadge } from '../../components/verdict-badge';
import { STORIES } from '../../mocks/data';

const PERIODS = ['today', 'week', 'month'] as const;

// The counts per period, until the API gives them
const COUNTS = {
  today: [12, 3, 1, 2],
  week: [46, 12, 5, 9],
  month: [118, 31, 14, 37],
};

/**
 * The start page: the four counters for a period and the stories updated last (design frame "Dashboard").
 */
export function DashboardPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>('week');
  const [pending, progress, review, published] = COUNTS[period];
  const first = user?.name.split(' ')[0] ?? '';

  return (
    <div className="flex flex-col gap-10">
      <header className="flex items-start justify-between gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-page-title font-bold tracking-tight text-ink-soft">
            {t(`dashboard.title.${period}`)}
          </h1>
          <p className="text-[17px] text-ink-soft">
            {t('dashboard.greeting', { name: first })}
          </p>
        </div>
        <FormField label={t('dashboard.period')} className="w-60">
          {(control) => (
            <Select
              {...control}
              value={period}
              onValueChange={(value) => setPeriod(value as typeof period)}
              options={PERIODS.map((value) => ({
                value,
                label: t(`dashboard.periods.${value}`),
              }))}
            />
          )}
        </FormField>
      </header>

      <div className="grid grid-cols-2 gap-6 xl:grid-cols-4">
        <StatCard
          tint="pending"
          label={t('dashboard.stats.pending')}
          value={pending}
          caption={t('dashboard.stats.pendingCaption')}
        />
        <StatCard
          tint="progress"
          label={t('dashboard.stats.progress')}
          value={progress}
          caption={t('dashboard.stats.progressCaption')}
        />
        <StatCard
          tint="review"
          label={t('dashboard.stats.review')}
          value={review}
          caption={t('dashboard.stats.reviewCaption')}
        />
        <StatCard
          tint="published"
          label={t('dashboard.stats.published')}
          value={published}
          caption={t(`dashboard.stats.publishedCaption.${period}`)}
        />
      </div>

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
        <DataTable
          label={t('dashboard.recent')}
          rows={STORIES.slice(0, 6)}
          rowId={(story) => story.id}
          columns={[
            {
              key: 'story',
              header: t('dashboard.columns.story'),
              cell: (story) => (
                <div className="flex flex-col gap-0.5">
                  <Link
                    to={`/stories/${story.id}`}
                    className="text-[15px] font-medium text-text hover:text-primary"
                  >
                    {story.title}
                  </Link>
                  <span className="text-[13px] text-text-muted">
                    {story.id} · {story.category}
                  </span>
                </div>
              ),
            },
            {
              key: 'status',
              header: t('dashboard.columns.status'),
              cell: (story) => (
                <StatusBadge status={story.status}>
                  {t(`stories.status.${story.status}`)}
                </StatusBadge>
              ),
            },
            {
              key: 'verdict',
              header: t('dashboard.columns.verdict'),
              cell: (story) => (
                <VerdictBadge kind={story.verdict}>
                  {story.verdict
                    ? t(`stories.verdict.${story.verdict}`)
                    : t('stories.notRated')}
                </VerdictBadge>
              ),
            },
            {
              key: 'assignee',
              header: t('dashboard.columns.assignee'),
              cell: (story) => story.assignee ?? t('stories.unassigned'),
            },
            {
              key: 'updated',
              header: t('dashboard.columns.updated'),
              cell: (story) => story.updated,
            },
          ]}
        />
      </section>
    </div>
  );
}
