import { Archive } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Button } from '../../components/button';
import { SummaryBox } from '../../components/card';
import { Dialog } from '../../components/dialog';
import { lower, useStoryActions, type Story } from './story-api';

/**
 * Archive Story: what is being archived, then the story moves to Archived stories (nothing is deleted, and it can be
 * restored from there). The API takes no reason for archiving, so none is asked for.
 */
export function ArchiveStoryDialog({
  story,
  onClose,
}: {
  story: Story | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { archive } = useStoryActions(story?.id ?? '');
  return (
    <Dialog
      open={!!story}
      onOpenChange={(open) => !open && !archive.isPending && onClose()}
      locked={archive.isPending}
      title={t('story.archive.title')}
      icon={<Archive />}
      iconTone="warning"
      footer={
        <>
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={archive.isPending}
          >
            {t('common.cancel')}
          </Button>
          <Button
            className="bg-amber-600 hover:bg-amber-700"
            loading={archive.isPending}
            onClick={() =>
              archive.mutate(undefined, {
                onSuccess: () => {
                  onClose();
                  navigate('/trash/stories');
                },
              })
            }
          >
            <Archive aria-hidden="true" className="size-4" />
            {t('story.archive.submit')}
          </Button>
        </>
      }
    >
      {story && (
        <div className="flex flex-col gap-4">
          <SummaryBox className="flex flex-col gap-3">
            <b className="font-mono text-xs tracking-wide text-text">
              {story.storyId}
            </b>
            <p className="text-sm font-semibold text-text">“{story.title}”</p>
            <p className="flex items-center gap-3 border-t border-line pt-3 text-xs text-text-muted">
              <span>
                {t('story.assignee')}:{' '}
                <b className="font-medium text-text">
                  {story.assignee?.name ?? t('stories.unassigned')}
                </b>
              </span>
              <span aria-hidden="true">•</span>
              <span className="text-text">
                {t(`stories.status.${lower(story.status)}`)}
              </span>
            </p>
          </SummaryBox>
          <p className="text-sm leading-6 text-text-muted">
            {t('story.archive.note')}
          </p>
        </div>
      )}
    </Dialog>
  );
}
