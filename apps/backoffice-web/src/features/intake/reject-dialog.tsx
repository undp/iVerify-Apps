import { AlertTriangle } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { SummaryBox } from '../../components/card';
import { Dialog } from '../../components/dialog';
import { FormField } from '../../components/form-field';
import { Textarea } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import type { Intake } from '../../mocks/data';

/** Reject Intake: a summary of the request and, optionally, the reason; the intake moves to Rejected intakes. */
export function RejectDialog({
  intake,
  onClose,
}: {
  intake: Intake | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [remarks, setRemarks] = useState('');
  const [seen, setSeen] = useState<string | null>(null);
  if (intake && seen !== intake.id) {
    setSeen(intake.id);
    setRemarks('');
  }

  return (
    <Dialog
      open={!!intake}
      onOpenChange={(open) => !open && onClose()}
      title={t('intake.reject.title')}
      icon={<AlertTriangle />}
      iconTone="danger"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              toast.success(t('intake.reject.done', { id: intake?.id }));
              onClose();
            }}
          >
            {t('intake.reject.submit')}
          </Button>
        </>
      }
    >
      {intake && (
        <div className="flex flex-col gap-5">
          <SummaryBox className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <b className="font-mono text-xs tracking-wide text-text">
                {intake.id}
              </b>
              <span className="rounded-full border border-line-strong bg-white px-2.5 py-0.5 text-xs text-text-muted">
                {intake.tipline}
              </span>
            </div>
            <p className="text-sm leading-6 text-text">
              “{intake.description}”
            </p>
          </SummaryBox>
          <FormField label={t('intake.reject.remarks')}>
            {(control) => (
              <Textarea
                {...control}
                rows={3}
                placeholder={t('intake.reject.remarksPlaceholder')}
                value={remarks}
                onChange={(event) => setRemarks(event.target.value)}
              />
            )}
          </FormField>
        </div>
      )}
    </Dialog>
  );
}
