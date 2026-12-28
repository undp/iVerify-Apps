import { Archive } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useLocation, useParams } from 'react-router';
import { useCategories } from '../../api/lookups';
import { useAuth } from '../../auth/auth-context';
import { CategoryChip, StatusBadge } from '../../components/badge';
import { Button } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { QueryError } from '../../components/query-error';
import { Spinner } from '../../components/spinner';
import { StoryFlags } from '../../components/story-flags';
import { Stepper } from '../../components/stepper';
import { GraphqlError } from '../../graphql/transport';
import { formatDateTime, formatRelative } from '../../lib/format';
import { ArchiveStoryDialog } from './archive-story-dialog';
import { isReassignable } from '../stories/assignment';
import { LockedAssignee } from '../stories/locked-assignee';
import { AssigneeField } from './assignee-field';
import { RemarkBanner } from './remark-banner';
import { isMoveBack } from './remark-move';
import { lower, useStory, useStoryHistory } from './story-api';
import { DraftProvider } from './story-draft';
import { isSensitive } from '../../lib/story-flags';
import { SensitiveNotice, SensitiveToggle } from './sensitive-control';
import { factsOf } from './story-facts';

const STEPS = ['research', 'writing', 'review', 'approval'] as const;

/**
 * The frame of a story: where it is (Stories / ID), its title, a line about its state, the four steps, and the step
 * itself below. The story comes from the API; the texts being written are held by the draft the steps share.
 */
export function StoryLayout() {
  const { t, i18n } = useTranslation();
  const { can } = useAuth();
  const { storyId = '' } = useParams();
  const { pathname } = useLocation();
  const query = useStory(storyId);
  const history = useStoryHistory(query.data?.id);
  const categories = useCategories();
  const [archiving, setArchiving] = useState(false);
  const language = i18n.resolvedLanguage ?? 'en';

  if (query.isPending) {
    return (
      <div className="flex justify-center py-24">
        <Spinner className="size-8" />
      </div>
    );
  }
  if (query.isError) {
    if (
      query.error instanceof GraphqlError &&
      query.error.code === 'NOT_FOUND'
    ) {
      return (
        <EmptyState
          title={t('story.notFound')}
          description={t('story.notFoundHint')}
          action={
            <Link
              to="/stories"
              className="text-sm text-primary hover:underline"
            >
              {t('story.published.back')}
            </Link>
          }
        />
      );
    }
    return (
      <QueryError error={query.error} onRetry={() => void query.refetch()} />
    );
  }

  const story = query.data;
  const facts = factsOf(story, history.data ?? []);
  const status = lower(story.status);
  const category = categories.data?.find(
    (item) => item.id === story.categoryId,
  );

  const segment = pathname.split('/').pop() ?? 'research';
  const step = Math.max(0, STEPS.indexOf(segment as (typeof STEPS)[number]));
  const base = `/stories/${story.storyId}`;

  // Who has the story can be changed by someone who may assign stories, until it is published or archived (then it is
  // shown with a lock and the reason, so they do not look for the drop-down)
  const mayAssign = can('story.assign');
  const reassignable = mayAssign && isReassignable(story);

  const when = (value: string | null) =>
    value ? formatDateTime(value, language) : '';
  let meta: ReactNode;
  if (story.archivedAt) {
    meta = t('story.archivedBy', {
      name: story.archivedByName ?? '–',
      at: when(story.archivedAt),
    });
  } else if (status === 'pending' || status === 'in_progress') {
    // The drop-down says it for those who can change it
    meta = reassignable
      ? null
      : story.assignee
        ? `${t('story.assignee')} : ${story.assignee.name}`
        : t('story.notAssignedYet');
  } else if (status === 'ready_for_review') {
    meta = t('story.writtenBy', {
      name: facts.submittedBy ?? '–',
      at: when(facts.submittedAt),
    });
  } else if (status === 'final_approval') {
    meta = t(
      facts.approvedByRole ? 'story.approvedByRole' : 'story.approvedBy',
      {
        name: facts.approvedBy ?? '–',
        role: facts.approvedByRole,
        at: when(facts.approvedAt),
      },
    );
  } else if (status === 'published') {
    meta = t('story.publishedBy', {
      name: facts.publishedBy ?? '–',
      at: when(facts.publishedAt),
    });
  } else {
    meta = t('story.unpublishedNote');
  }
  const side = story.archivedAt
    ? t('story.inArchive')
    : status === 'published'
      ? t('story.inPublished')
      : status === 'unpublished'
        ? t('story.inUnpublished')
        : status === 'final_approval'
          ? t('story.inFinalQueue')
          : t('story.draftSaved', {
              ago: formatRelative(story.updatedAt, language),
            });

  return (
    <DraftProvider key={story.id} story={story}>
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-text-muted">
            <nav aria-label={t('common.breadcrumb')} className="flex gap-1.5">
              <Link to="/stories" className="hover:text-text">
                {t('nav.stories')}
              </Link>
              <span aria-hidden="true">/</span>
              <span className="text-text">{story.storyId}</span>
            </nav>
            <span>{side}</span>
          </div>
          <h1 className="text-[28px] leading-9 font-bold tracking-tight break-words text-ink-soft">
            {story.title}
          </h1>
          {/* On a phone the assignee and Archive go under the status and the approver, instead of past the edge */}
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 md:flex-nowrap">
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge
                status={status}
                dot={false}
                className={
                  status === 'published'
                    ? 'rounded-full border border-emerald-200 px-2.5'
                    : 'px-2.5'
                }
              >
                {t(`stories.status.${status}`)}
              </StatusBadge>
              {category && <CategoryChip>{category.name}</CategoryChip>}
              <StoryFlags flags={story.flags} />
              <span className="text-sm text-text-muted">{meta}</span>
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-x-6 gap-y-2 md:flex-nowrap">
              {reassignable && <AssigneeField story={story} highlight />}
              {mayAssign && !reassignable && (
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-text-muted">{t('story.assignee')}</span>
                  <span className="text-text">
                    <LockedAssignee
                      name={story.assignee?.name}
                      archived={!!story.archivedAt}
                      tip
                    />
                  </span>
                </div>
              )}
              {!story.archivedAt &&
                story.status !== 'PUBLISHED' &&
                story.status !== 'UNPUBLISHED' && (
                  <SensitiveToggle story={story} />
                )}
              {status === 'final_approval' &&
                !story.archivedAt &&
                can('story.archive') &&
                (!isSensitive(story) || can('story.handle_sensitive')) && (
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
          </div>
        </header>

        <SensitiveNotice story={story} />

        <Stepper
          current={step}
          steps={STEPS.map((key) => ({
            label: t(`story.steps.${key}`),
            to: `${base}/${key}`,
          }))}
        />

        {!story.archivedAt &&
          story.lastRemark &&
          isMoveBack(story.lastRemark) && (
            <RemarkBanner move={story.lastRemark} />
          )}

        <Outlet context={{ story, facts }} />

        <ArchiveStoryDialog
          story={archiving ? story : null}
          onClose={() => setArchiving(false)}
        />
      </div>
    </DraftProvider>
  );
}
