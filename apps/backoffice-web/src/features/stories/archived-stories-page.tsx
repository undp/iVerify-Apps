import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CategoryChip } from '../../components/badge';
import { Button } from '../../components/button';
import { SummaryBox } from '../../components/card';
import { Dialog } from '../../components/dialog';
import { PageHeader } from '../../components/page-header';
import { useToast } from '../../components/toast-context';
import { VerdictBadge } from '../../components/verdict-badge';
import { ARCHIVED_STORIES, type StorySummary } from '../../mocks/data';
import { StoryList } from './story-list';

function RestoreStoryDialog({
  story,
  onClose,
}: {
  story: StorySummary | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  return (
    <Dialog
      open={!!story}
      onOpenChange={(open) => !open && onClose()}
      title={t('archived.restoreTitle')}
      icon={<RefreshCw />}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={() => {
              toast.success(t('archived.restored', { id: story?.id }));
              onClose();
            }}
          >
            {t('archived.restore')}
          </Button>
        </>
      }
    >
      {story && (
        <div className="flex flex-col gap-6">
          <SummaryBox className="flex flex-col gap-3">
            <p className="text-lg text-text">{story.title}</p>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded border border-line-strong bg-white px-2 py-0.5 text-text-muted">
                {story.id}
              </span>
              <CategoryChip className="rounded-md bg-slate-50">
                {story.category}
              </CategoryChip>
              {story.verdict && (
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5">
                  <VerdictBadge kind={story.verdict}>
                    {t(`stories.verdict.${story.verdict}`)}
                  </VerdictBadge>
                </span>
              )}
              <span className="rounded border border-line-strong bg-white px-2 py-0.5 text-text-muted">
                {t('archived.archivedBy')}{' '}
                <b className="text-text">{story.archivedBy}</b>
              </span>
            </div>
          </SummaryBox>
          <section className="flex flex-col gap-2.5">
            <h3 className="text-xs font-semibold tracking-wider text-text-muted uppercase">
              {t('archived.remarks')}
            </h3>
            <SummaryBox
              tone="info"
              className="min-h-20 text-[15px] leading-6 text-text"
            >
              Request appear to be dubious, sensationalist, or emotionally
              manipulative
            </SummaryBox>
          </section>
        </div>
      )}
    </Dialog>
  );
}

/** Trash / Archived stories: fact-checks moved out of the active list, which can be restored. */
export function ArchivedStoriesPage() {
  const { t } = useTranslation();
  const [restoring, setRestoring] = useState<StorySummary | null>(null);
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
        rows={ARCHIVED_STORIES}
        mode="archive"
        menu={(story) => [
          {
            label: t('archived.restore'),
            icon: <RefreshCw />,
            onSelect: () => setRestoring(story),
          },
        ]}
      />
      <RestoreStoryDialog
        story={restoring}
        onClose={() => setRestoring(null)}
      />
    </div>
  );
}
