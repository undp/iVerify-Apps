import { Archive } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Button } from '../../components/button';
import { CategoryChip } from '../../components/badge';
import { SummaryBox } from '../../components/card';
import { Dialog } from '../../components/dialog';
import { useToast } from '../../components/toast-context';
import { Textarea } from '../../components/text-field';
import type { StoryDetail } from '../../mocks/data';

/** Archive Story: a summary of the story and an optional reason; the story moves to Archived stories. */
export function ArchiveStoryDialog({
  story,
  onClose,
}: {
  story: StoryDetail | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const [reason, setReason] = useState('');
  return (
    <Dialog
      open={!!story}
      onOpenChange={(open) => !open && onClose()}
      title={t('story.archive.title')}
      icon={<Archive />}
      iconTone="warning"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            className="bg-amber-600 hover:bg-amber-700"
            onClick={() => {
              toast.success(t('story.archive.done', { id: story?.id }));
              onClose();
              navigate('/trash/stories');
            }}
          >
            <Archive aria-hidden="true" className="size-4" />
            {t('story.archive.submit')}
          </Button>
        </>
      }
    >
      {story && (
        <div className="flex flex-col gap-5">
          <SummaryBox className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <b className="font-mono text-xs tracking-wide text-text">
                {story.id}
              </b>
              <CategoryChip>{story.category}</CategoryChip>
            </div>
            <p className="text-sm font-semibold text-text">“{story.title}”</p>
            <p className="flex items-center gap-3 border-t border-line pt-3 text-xs text-text-muted">
              <span>
                {t('story.assignee')}:{' '}
                <b className="font-medium text-text">{story.assignee}</b>
              </span>
              <span aria-hidden="true">•</span>
              <span className="inline-flex items-center gap-1.5 text-text">
                <span className="size-1.5 rounded-full bg-primary" />
                {t('stories.status.in_progress')}
              </span>
            </p>
          </SummaryBox>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="archive-reason"
              className="text-sm font-semibold text-slate-700"
            >
              {t('story.archive.reason')}{' '}
              <span className="font-normal text-text-muted">
                ({t('common.optional')})
              </span>
            </label>
            <Textarea
              id="archive-reason"
              rows={3}
              placeholder={t('story.archive.reasonPlaceholder')}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </div>
        </div>
      )}
    </Dialog>
  );
}
