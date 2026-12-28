import { Archive } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Button } from '../../components/button';
import { SummaryBox } from '../../components/card';
import { Dialog } from '../../components/dialog';
import { FormField } from '../../components/form-field';
import { Textarea } from '../../components/text-field';
import { lower, useStoryActions, type Story } from './story-api';

/**
 * Archive Story: what is being archived and, if the person wants, why; then the story moves to Archived stories
 * (nothing is deleted, and it can be restored from there).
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
  const [reason, setReason] = useState('');
  // Starts empty each time the box opens for a story
  const [seen, setSeen] = useState<string | null>(null);
  if ((story?.id ?? null) !== seen) {
    setSeen(story?.id ?? null);
    setReason('');
  }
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
              archive.mutate(reason.trim(), {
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
          <FormField
            label={`${t('story.archive.reason')} (${t('common.optional')})`}
            hint={t('story.archive.note')}
          >
            {(control) => (
              <Textarea
                {...control}
                rows={3}
                maxLength={1000}
                placeholder={t('story.archive.reasonPlaceholder')}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            )}
          </FormField>
        </div>
      )}
    </Dialog>
  );
}
