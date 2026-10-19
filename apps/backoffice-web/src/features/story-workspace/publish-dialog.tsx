import { Check, Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CategoryChip } from '../../components/badge';
import { Button } from '../../components/button';
import { SummaryBox } from '../../components/card';
import { Dialog } from '../../components/dialog';
import { VerdictLabel, type VerdictInfo } from '../../components/verdict-badge';
import type { Story } from './story-api';

/** Publish fact-check: a last look at what is going out and what was checked, then Confirm and publish. */
export function PublishDialog({
  story,
  category,
  verdict,
  checks,
  busy,
  onClose,
  onConfirm,
}: {
  story: Story | null;
  category?: string;
  verdict?: VerdictInfo;
  checks: { done: number; total: number };
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog
      open={!!story}
      onOpenChange={(open) => !open && !busy && onClose()}
      locked={busy}
      title={t('story.publish.title')}
      icon={<Globe />}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </Button>
          <Button loading={busy} onClick={onConfirm}>
            {t('story.publish.confirm')}
          </Button>
        </>
      }
    >
      {story && (
        <div className="flex flex-col gap-5">
          <SummaryBox className="flex flex-col gap-3">
            <p className="text-lg text-text">{story.title}</p>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded border border-line-strong bg-white px-2 py-0.5 text-text-muted">
                {story.storyId}
              </span>
              {category && (
                <CategoryChip className="rounded-md bg-slate-50">
                  {category}
                </CategoryChip>
              )}
              {verdict && (
                <span className="rounded-full border border-line-strong bg-white px-2.5 py-0.5">
                  <VerdictLabel verdict={verdict} fallback="" />
                </span>
              )}
            </div>
          </SummaryBox>
          <ul className="flex flex-col gap-3 text-sm text-text">
            {[t('story.publish.checks', checks), t('story.publish.note')].map(
              (line) => (
                <li key={line} className="flex items-center gap-3">
                  <Check
                    aria-hidden="true"
                    className="size-3.5 text-success"
                    strokeWidth={3}
                  />
                  {line}
                </li>
              ),
            )}
          </ul>
        </div>
      )}
    </Dialog>
  );
}
