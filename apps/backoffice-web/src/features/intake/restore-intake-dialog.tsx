import { RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { SummaryBox } from '../../components/card';
import { Dialog } from '../../components/dialog';
import { useIntakeActions, type IntakeItem } from './intake-api';
import { Block, IntakeChips, MediaAndSender } from './intake-parts';

/** Restore Intake: the request as it was, who sent it, and the reason it was rejected; Restore puts it back. */
export function RestoreIntakeDialog({
  intake,
  onClose,
}: {
  intake: IntakeItem | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { restore } = useIntakeActions();
  return (
    <Dialog
      open={!!intake}
      onOpenChange={(open) => !open && !restore.isPending && onClose()}
      locked={restore.isPending}
      size="lg"
      title={t('intake.restore.title')}
      icon={<RefreshCw />}
      meta={intake && <IntakeChips intake={intake} />}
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
              intake && restore.mutate(intake.id, { onSuccess: onClose })
            }
          >
            {t('intake.restore.submit')}
          </Button>
        </>
      }
    >
      {intake && (
        <div className="flex flex-col gap-6">
          <Block title={t('intake.dialog.description')}>
            <SummaryBox className="text-[15px] leading-6 text-text">
              {intake.description}
            </SummaryBox>
          </Block>
          <Block title={t('intake.dialog.media')}>
            <MediaAndSender intake={intake} />
          </Block>
          <Block title={t('intake.restore.reason')}>
            <SummaryBox
              tone="danger"
              className="min-h-20 text-[15px] leading-6 text-text"
            >
              {intake.rejectionReason || t('intake.restore.noReason')}
            </SummaryBox>
          </Block>
        </div>
      )}
    </Dialog>
  );
}
