import { Archive } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useLocation } from 'react-router';
import { useAuth } from '../../auth/auth-context';
import {
  CategoryChip,
  StatusBadge,
  type StoryStatus,
} from '../../components/badge';
import { Button } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { Stepper } from '../../components/stepper';
import { ArchiveStoryDialog } from './archive-story-dialog';
import { useStoryFromRoute } from './story-context';

const STEPS = ['research', 'writing', 'review', 'approval'] as const;

/**
 * The frame of a story: where it is (Stories / ID), its title, a line about its state, the four steps, and the
 * step itself below. The line and what is at the right depend on the step for now, so that each design frame can be
 * seen; once the screens are connected they follow the story's own status.
 */
export function StoryLayout() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const story = useStoryFromRoute();
  const { pathname } = useLocation();
  const [archiving, setArchiving] = useState(false);

  if (!story) {
    return (
      <EmptyState
        title={t('story.notFound')}
        description={t('story.notFoundHint')}
      />
    );
  }

  const segment = pathname.split('/').pop() ?? 'research';
  const published = segment === 'published';
  const step = published
    ? 3
    : Math.max(0, STEPS.indexOf(segment as (typeof STEPS)[number]));
  const base = `/stories/${story.id}`;

  const status: StoryStatus = published
    ? 'published'
    : (
        [
          'in_progress',
          'in_progress',
          'ready_for_review',
          'final_approval',
        ] as const
      )[step];
  const meta: ReactNode =
    status === 'in_progress' ? (
      <span className="text-sm text-text-muted">
        {t('story.assignee')} : {story.assignee}
      </span>
    ) : status === 'ready_for_review' ? (
      <span className="text-sm text-text-muted">
        {t('story.writtenBy', { name: story.writtenBy, at: story.submitted })}
      </span>
    ) : status === 'final_approval' ? (
      <span className="text-sm text-text-muted">
        {t('story.approvedBy', {
          name: story.approvedBy,
          at: story.approvedAt,
        })}
      </span>
    ) : (
      <span className="text-sm text-text-muted">
        {t('story.publishedBy', {
          name: 'Amina Diallo',
          at: story.publishedAt,
        })}
      </span>
    );
  const side =
    status === 'in_progress' || status === 'ready_for_review'
      ? t('story.draftSaved', { ago: '2 min' })
      : t(status === 'published' ? 'story.inPublished' : 'story.inFinalQueue');

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <div className="flex items-center justify-between text-xs text-text-muted">
          <nav aria-label={t('common.breadcrumb')} className="flex gap-1.5">
            <Link to="/stories" className="hover:text-text">
              {t('nav.stories')}
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-text">{story.id}</span>
          </nav>
          <span>{side}</span>
        </div>
        <h1 className="text-[28px] leading-9 font-bold tracking-tight text-ink-soft">
          {story.title}
        </h1>
        <div className="flex items-center justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status={status}>
              {t(`stories.status.${status}`)}
            </StatusBadge>
            {status !== 'in_progress' && (
              <CategoryChip>{story.category}</CategoryChip>
            )}
            {meta}
          </div>
          {status === 'final_approval' && can('story.archive') && (
            <Button
              variant="link"
              className="gap-2 text-sm text-text"
              onClick={() => setArchiving(true)}
            >
              <Archive aria-hidden="true" className="size-4" />
              {t('story.archive.action')}
            </Button>
          )}
        </div>
      </header>

      <Stepper
        current={step}
        steps={STEPS.map((key) => ({
          label: t(`story.steps.${key}`),
          to: `${base}/${key}`,
        }))}
      />

      <Outlet context={{ story }} />

      <ArchiveStoryDialog
        story={archiving ? story : null}
        onClose={() => setArchiving(false)}
      />
    </div>
  );
}
