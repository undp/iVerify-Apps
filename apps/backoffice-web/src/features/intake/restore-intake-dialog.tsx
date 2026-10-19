import { RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { SummaryBox } from '../../components/card';
import { Dialog } from '../../components/dialog';
import { useToast } from '../../components/toast-context';
import type { Intake } from '../../mocks/data';
import { Block, IntakeChips, MediaAndSender } from './intake-parts';

/** Restore Intake: the request as it was, who sent it, and the reason it was rejected; Restore puts it back. */
export function RestoreIntakeDialog({
  intake,
  onClose,
}: {
  intake: Intake | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  return (
    <Dialog
      open={!!intake}
      onOpenChange={(open) => !open && onClose()}
      size="lg"
      title={t('intake.restore.title')}
      icon={<RefreshCw />}
      meta={intake && <IntakeChips intake={intake} />}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={() => {
              toast.success(t('intake.restore.done', { id: intake?.id }));
              onClose();
            }}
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
            <MediaAndSender />
          </Block>
          <Block title={t('intake.restore.reason')}>
            <SummaryBox
              tone="danger"
              className="min-h-20 text-[15px] leading-6 text-text"
            >
              {intake.rejectionReason}
            </SummaryBox>
          </Block>
        </div>
      )}
    </Dialog>
  );
}
