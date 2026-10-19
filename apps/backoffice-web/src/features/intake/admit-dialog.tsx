import { FileText } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { SummaryBox } from '../../components/card';
import { Checkbox } from '../../components/checkbox';
import { Dialog } from '../../components/dialog';
import { FormField } from '../../components/form-field';
import { TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import { INTAKE_CRITERIA, type Intake } from '../../mocks/data';
import { Block, IntakeChips, MediaAndSender } from './intake-parts';

/**
 * Admit Intake: the title the story will have, the request as it came in, who sent it, the similar submissions
 * grouped under it, and the intake checklist. The button waits until every item is ticked.
 */
export function AdmitDialog({
  intake,
  onClose,
}: {
  intake: Intake | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [seen, setSeen] = useState<string | null>(null);

  // A new intake starts from its own title and an empty checklist
  if (intake && seen !== intake.id) {
    setSeen(intake.id);
    setTitle(`[TEMP] ${intake.description.split('. ')[0]}`);
    setChecked({});
  }

  const done = INTAKE_CRITERIA.every((criterion) => checked[criterion.id]);

  return (
    <Dialog
      open={!!intake}
      onOpenChange={(open) => !open && onClose()}
      size="xl"
      title={t('intake.admit.title')}
      icon={<FileText />}
      meta={intake && <IntakeChips intake={intake} />}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            disabled={!done || !title.trim()}
            onClick={() => {
              toast.success(t('intake.admit.done', { id: intake?.id }));
              onClose();
            }}
          >
            {t('intake.admit.submit')}
          </Button>
        </>
      }
    >
      {intake && (
        <div className="flex flex-col gap-6">
          <FormField label={t('intake.admit.storyTitle')}>
            {(control) => (
              <TextField
                {...control}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            )}
          </FormField>

          <Block title={t('intake.dialog.description')}>
            <SummaryBox className="text-[15px] leading-6 text-text">
              {intake.description}
            </SummaryBox>
          </Block>

          <Block title={t('intake.dialog.media')}>
            <MediaAndSender>
              <SummaryBox
                tone="notice"
                className="flex items-start justify-between gap-4 text-[13px] text-amber-900"
              >
                <span>{t('intake.admit.similar', { count: 3 })}</span>
                <button type="button" className="shrink-0 underline">
                  {t('intake.admit.viewAll')}
                </button>
              </SummaryBox>
            </MediaAndSender>
          </Block>

          <Block title={t('intake.admit.checklist')}>
            <div className="grid grid-cols-2 gap-x-8 gap-y-4">
              {INTAKE_CRITERIA.map((criterion) => (
                <Checkbox
                  key={criterion.id}
                  label={criterion.text}
                  checked={!!checked[criterion.id]}
                  onCheckedChange={(next) =>
                    setChecked((all) => ({ ...all, [criterion.id]: next }))
                  }
                />
              ))}
            </div>
          </Block>
        </div>
      )}
    </Dialog>
  );
}
