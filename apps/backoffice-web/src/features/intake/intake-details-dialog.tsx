import { FileText } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { SummaryBox } from '../../components/card';
import { Dialog } from '../../components/dialog';
import { formatDateTime } from '../../lib/format';
import { NoDescription } from './attachment-note';
import type { IntakeItem } from './intake-api';
import { Block, IntakeChips, MediaAndSender } from './intake-parts';
import { useChannelLabel } from './use-channel-label';

/**
 * An intake opened from its row, to read before deciding: its ID, tipline, time received, title, the whole description, the
 * link and attachments, and who sent it. Whoever may manage intakes also finds Admit and Reject, which close this and open the
 * ones the row's menu opens; everyone else can only read.
 */
export function IntakeDetailsDialog({
  intake,
  onClose,
  onAdmit,
  onReject,
}: {
  intake: IntakeItem | null;
  onClose: () => void;
  onAdmit?: (intake: IntakeItem) => void;
  onReject?: (intake: IntakeItem) => void;
}) {
  const { t, i18n } = useTranslation();
  const channelLabel = useChannelLabel();
  return (
    <Dialog
      open={!!intake}
      onOpenChange={(open) => !open && onClose()}
      size="xl"
      title={t('intake.details.title')}
      icon={<FileText />}
      meta={intake && <IntakeChips intake={intake} />}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.close')}
          </Button>
          {onReject && intake && (
            <Button variant="dangerOutline" onClick={() => onReject(intake)}>
              {t('intake.menu.reject')}
            </Button>
          )}
          {onAdmit && intake && (
            <Button onClick={() => onAdmit(intake)}>
              {t('intake.menu.admit')}
            </Button>
          )}
        </>
      }
    >
      {intake && (
        <div className="flex flex-col gap-6">
          <dl className="grid grid-cols-1 gap-x-8 gap-y-3 text-[13px] sm:grid-cols-2">
            <div className="flex justify-between gap-3">
              <dt className="text-text-muted">{t('intake.columns.id')}</dt>
              <dd className="font-medium text-text">{intake.intakeId}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-text-muted">{t('intake.columns.tipline')}</dt>
              <dd className="font-medium text-text">
                {channelLabel(intake.channel)}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-text-muted">
                {t('intake.details.received')}
              </dt>
              <dd className="text-text">
                {formatDateTime(
                  intake.receivedAt,
                  i18n.resolvedLanguage ?? 'en',
                )}
              </dd>
            </div>
            {intake.title && (
              <div className="flex justify-between gap-3">
                <dt className="text-text-muted">
                  {t('intake.details.titleLabel')}
                </dt>
                <dd className="min-w-0 text-right font-medium break-words text-text">
                  {intake.title}
                </dd>
              </div>
            )}
          </dl>

          <Block title={t('intake.dialog.description')}>
            <SummaryBox className="text-[15px] leading-6 break-words whitespace-pre-wrap text-text">
              {intake.description || (
                <NoDescription
                  kinds={intake.attachmentKinds}
                  url={intake.url}
                />
              )}
            </SummaryBox>
          </Block>

          <Block title={t('intake.dialog.media')}>
            <MediaAndSender intake={intake} />
          </Block>
        </div>
      )}
    </Dialog>
  );
}
