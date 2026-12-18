import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCategories, useVerdicts } from '../../api/lookups';
import { useAuth } from '../../auth/auth-context';
import { CategoryChip } from '../../components/badge';
import { Button } from '../../components/button';
import { SummaryBox } from '../../components/card';
import { Dialog } from '../../components/dialog';
import { PageHeader } from '../../components/page-header';
import { VerdictLabel } from '../../components/verdict-badge';
import { isSensitive } from '../../lib/story-flags';
import { useStoryActions, type StoryItem } from './stories-api';
import { StoryList } from './story-list';

function RestoreStoryDialog({
  story,
  onClose,
}: {
  story: StoryItem | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { restore } = useStoryActions();
  const categories = useCategories();
  const verdicts = useVerdicts();
  const category = categories.data?.find(
    (item) => item.id === story?.categoryId,
  );
  const verdict = verdicts.data?.find((item) => item.id === story?.verdictId);
  return (
    <Dialog
      open={!!story}
      onOpenChange={(open) => !open && !restore.isPending && onClose()}
      locked={restore.isPending}
      title={t('archived.restoreTitle')}
      icon={<RefreshCw />}
      footer={
        <>
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={restore.isPending}
          >
            {t('common.cancel')}
          </Button>
          <Button
            loading={restore.isPending}
            onClick={() =>
              story && restore.mutate(story.id, { onSuccess: onClose })
            }
          >
            {t('archived.restore')}
          </Button>
        </>
      }
    >
      {story && (
        <SummaryBox className="flex flex-col gap-3">
          <p className="text-lg text-text">{story.title}</p>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded border border-line-strong bg-white px-2 py-0.5 text-text-muted">
              {story.storyId}
            </span>
            {category && (
              <CategoryChip className="rounded-md bg-slate-50">
                {category.name}
              </CategoryChip>
            )}
            {verdict && (
              <span className="rounded-full border border-line-strong bg-white px-2.5 py-0.5">
                <VerdictLabel verdict={verdict} fallback="" />
              </span>
            )}
            {story.archivedByName && (
              <span className="rounded border border-line-strong bg-white px-2 py-0.5 text-text-muted">
                {t('archived.archivedBy')}{' '}
                <b className="text-text">{story.archivedByName}</b>
              </span>
            )}
          </div>
          {story.archivedReason && (
            <p className="border-t border-line pt-3 text-sm text-text-muted">
              <b className="font-medium text-text">{t('archived.reason')}</b>{' '}
              {story.archivedReason}
            </p>
          )}
        </SummaryBox>
      )}
    </Dialog>
  );
}

/** Trash / Archived stories: fact-checks moved out of the active list, which can be restored. */
export function ArchivedStoriesPage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const [restoring, setRestoring] = useState<StoryItem | null>(null);
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        crumbs={[
          { label: t('nav.trash') },
          { label: t('nav.archivedStories') },
        ]}
        title={t('archived.title')}
        description={t('archived.description')}
      />
      <StoryList
        archived
        menu={(story) =>
          can('story.archive') &&
          (!isSensitive(story) || can('story.handle_sensitive'))
            ? [
                {
                  label: t('archived.restore'),
                  icon: <RefreshCw />,
                  onSelect: () => setRestoring(story),
                },
              ]
            : []
        }
      />
      <RestoreStoryDialog
        story={restoring}
        onClose={() => setRestoring(null)}
      />
    </div>
  );
}
