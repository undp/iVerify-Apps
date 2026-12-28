import { useTranslation } from 'react-i18next';
import { ChannelIcon } from '../../components/channel-icon';
import { MediaTile } from '../../components/media-tile';
import { formatRelative } from '../../lib/format';
import type { IntakeItem } from './intake-api';
import { useChannelLabel } from './use-channel-label';

/**
 * The two chips beside the title of the intake dialogs: its ID, and where it came from (the icon of that tipline in its own
 * colour) and how long ago.
 */
export function IntakeChips({ intake }: { intake: IntakeItem }) {
  const { t, i18n } = useTranslation();
  const channelLabel = useChannelLabel();
  return (
    <>
      <span className="rounded-md border border-azure-200 bg-primary-soft px-2 py-0.5 text-xs font-medium tracking-wide text-primary">
        {intake.intakeId}
      </span>
      <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-2.5 py-0.5 text-xs text-text">
        <ChannelIcon channel={intake.channel} />
        {channelLabel(intake.channel)}
        <span aria-hidden="true">•</span>
        {t('intake.received', {
          ago: formatRelative(intake.receivedAt, i18n.resolvedLanguage ?? 'en'),
        })}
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

/**
 * What came with an intake: its attachments and the link it was about, next to who sent it (the address is only
 * given to people who may see it). Anything else belonging in the right-hand column is passed as children.
 */
export function MediaAndSender({
  intake,
  children,
}: {
  intake: IntakeItem;
  children?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const attachments = intake.attachmentUrls;
  return (
    <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
      <div className="flex flex-col gap-3">
        {attachments.map((address) => (
          <MediaTile key={address} address={address} />
        ))}
        {intake.url && (
          <a
            href={intake.url}
            target="_blank"
            rel="noopener noreferrer"
            title={intake.url}
            className="truncate rounded-lg border border-line px-3 py-2 text-xs text-primary hover:underline"
          >
            {intake.url}
          </a>
        )}
        {attachments.length === 0 && !intake.url && (
          <p className="rounded-lg border border-dashed border-line px-3 py-6 text-center text-xs text-text-muted">
            {t('intake.dialog.noMedia')}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-4">
        <dl className="flex flex-col gap-3 rounded-lg border border-line p-4 text-[13px]">
          <div className="flex justify-between gap-3">
            <dt className="text-text-muted">{t('intake.dialog.sender')}</dt>
            <dd
              className="truncate text-text"
              title={intake.senderEmail ?? undefined}
            >
              {intake.senderEmail ?? t('intake.dialog.anonymous')}
            </dd>
          </div>
        </dl>
        {children}
      </div>
    </div>
  );
}
