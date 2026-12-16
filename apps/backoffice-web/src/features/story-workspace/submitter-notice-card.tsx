import { useTranslation } from 'react-i18next';
import { Card, CardTitle } from '../../components/card';
import { formatDateTime } from '../../lib/format';
import { useStoryContext } from './story-context';

/**
 * Whether the people who sent the claim in were emailed when the story was published: to how many and when, or why
 * not. No address is shown. Nothing is shown when nothing was recorded (stories published before this was kept).
 */
export function SubmitterNoticeCard() {
  const { t, i18n } = useTranslation();
  const { story } = useStoryContext();
  const notice = story.submitterNotice;
  if (!notice) return null;
  const at = formatDateTime(notice.at, i18n.resolvedLanguage ?? 'en');

  return (
    <Card className="flex flex-col gap-2">
      <CardTitle>{t('story.published.email.title')}</CardTitle>
      <div className="flex flex-col gap-1 text-[13px] leading-5 text-text">
        {notice.state === 'SENT' && (
          <p>{t('story.published.email.sent', { count: notice.count, at })}</p>
        )}
        {notice.state === 'SENT' && notice.failed > 0 && (
          <p className="text-danger">
            {t('story.published.email.someFailed', { count: notice.failed })}
          </p>
        )}
        {notice.state === 'FAILED' && (
          <p className="text-danger">
            {t('story.published.email.failed', { at })}
          </p>
        )}
        {notice.state === 'NO_EMAIL_ADDRESS' && (
          <p className="text-text-muted">
            {t('story.published.email.noAddress')}
          </p>
        )}
        {notice.state === 'NOT_CONFIGURED' && (
          <p className="text-text-muted">
            {t('story.published.email.notConfigured')}
          </p>
        )}
      </div>
    </Card>
  );
}
