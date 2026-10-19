import { MessageCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MediaTile } from '../../components/media-tile';
import { TRUST_SCORE, type Intake } from '../../mocks/data';

/** The two chips beside the title of the intake dialogs: its ID, and where it came from and how long ago. */
export function IntakeChips({ intake }: { intake: Intake }) {
  const { t } = useTranslation();
  return (
    <>
      <span className="rounded-md border border-azure-200 bg-primary-soft px-2 py-0.5 text-xs font-medium tracking-wide text-primary">
        {intake.id}
      </span>
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs text-status-published-text">
        <MessageCircle aria-hidden="true" className="size-3" />
        {intake.tipline}
        <span aria-hidden="true">•</span>
        {t('intake.received', { ago: intake.ago })}
      </span>
    </>
  );
}

/** A small capital label over a block of the intake dialogs ("INTAKE DESCRIPTION"). */
export function Block({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2.5">
      <h3 className="text-xs font-semibold tracking-wider text-text-muted uppercase">
        {title}
      </h3>
      {children}
    </section>
  );
}

/** The attached video next to who sent it and how far to trust it (the right-hand box of the dialogs). */
export function MediaAndSender({ children }: { children?: React.ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="grid grid-cols-2 items-start gap-4">
      <MediaTile
        fileName="storm_water_clip_monday.mp4"
        duration="0:42"
        kind="MP4"
        size="4.2 MB"
      />
      <div className="flex flex-col gap-4">
        <dl className="flex flex-col gap-3 rounded-lg border border-line p-4 text-[13px]">
          <div className="flex justify-between border-b border-line pb-3">
            <dt className="text-text-muted">{t('intake.dialog.sender')}</dt>
            <dd className="text-text">{t('intake.dialog.anonymous')}</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-text-muted">{t('intake.dialog.trust')}</dt>
            <dd className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs text-status-published-text">
              {TRUST_SCORE}
            </dd>
          </div>
        </dl>
        {children}
      </div>
    </div>
  );
}
