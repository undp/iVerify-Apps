import { AlertTriangle } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { SummaryBox } from '../../components/card';
import { Dialog } from '../../components/dialog';
import { FormField } from '../../components/form-field';
import { Textarea } from '../../components/text-field';
import { useIntakeActions, type IntakeItem } from './intake-api';
import { useChannelLabel } from './use-channel-label';

/** Reject Intake: a summary of the request and, optionally, the reason; the intake moves to Rejected intakes. */
export function RejectDialog({
  intake,
  onClose,
}: {
  intake: IntakeItem | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const channelLabel = useChannelLabel();
  const { reject } = useIntakeActions();
  const [remarks, setRemarks] = useState('');
  const [seen, setSeen] = useState<string | null>(null);
  // Opened again, it starts empty: the remarks of an intake that was not rejected are not kept
  if (!intake && seen !== null) setSeen(null);
  if (intake && seen !== intake.id) {
    setSeen(intake.id);
    setRemarks('');
  }

  return (
    <Dialog
      open={!!intake}
      onOpenChange={(open) => !open && !reject.isPending && onClose()}
      locked={reject.isPending}
      title={t('intake.reject.title')}
      icon={<AlertTriangle />}
      iconTone="danger"
      footer={
        <>
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={reject.isPending}
          >
            {t('common.cancel')}
          </Button>
          <Button
            variant="danger"
            loading={reject.isPending}
            onClick={() =>
              intake &&
              reject.mutate(
                { id: intake.id, reason: remarks.trim() || undefined },
                { onSuccess: onClose },
              )
            }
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
                {intake.intakeId}
              </b>
              <span className="rounded-full border border-line-strong bg-white px-2.5 py-0.5 text-xs text-text-muted">
                {channelLabel(intake.channel)}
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
