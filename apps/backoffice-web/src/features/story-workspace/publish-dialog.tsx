import { Check, Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CategoryChip } from '../../components/badge';
import { Button } from '../../components/button';
import { SummaryBox } from '../../components/card';
import { Dialog } from '../../components/dialog';
import { VerdictBadge } from '../../components/verdict-badge';
import type { StoryDetail } from '../../mocks/data';

/** Publish fact-check: a last look at what is going out and what was checked, then Confirm and publish. */
export function PublishDialog({
  story,
  checks,
  onClose,
  onConfirm,
}: {
  story: StoryDetail | null;
  checks: { done: number; total: number };
  onClose: () => void;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog
      open={!!story}
      onOpenChange={(open) => !open && onClose()}
      title={t('story.publish.title')}
      icon={<Globe />}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={onConfirm}>{t('story.publish.confirm')}</Button>
        </>
      }
    >
      {story && (
        <div className="flex flex-col gap-5">
          <SummaryBox className="flex flex-col gap-3">
            <p className="text-lg text-text">{story.title}</p>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded border border-line-strong bg-white px-2 py-0.5 text-text-muted">
                {story.id}
              </span>
              <CategoryChip className="rounded-md bg-slate-50">
                {story.category}
              </CategoryChip>
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5">
                <VerdictBadge kind={story.verdict}>
                  {t(`stories.verdict.${story.verdict}`)}
                </VerdictBadge>
              </span>
            </div>
          </SummaryBox>
          <ul className="flex flex-col gap-3 text-sm text-text">
            {[
              t('story.publish.checks', checks),
              t('story.publish.people', {
                writer: story.writtenBy,
                editor: story.approvedBy,
              }),
              t('story.publish.destination', {
                url: story.publicUrl.replace('https://', ''),
              }),
            ].map((line) => (
              <li key={line} className="flex items-center gap-3">
                <Check
                  aria-hidden="true"
                  className="size-3.5 text-success"
                  strokeWidth={3}
                />
                {line}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Dialog>
  );
}
