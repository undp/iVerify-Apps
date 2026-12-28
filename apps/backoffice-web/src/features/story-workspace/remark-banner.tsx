import { CornerUpLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatDateTime } from '../../lib/format';
import type { StoryStatus as ApiStatus } from '../../gql/graphql';
import type { MoveRemark } from './remark-move';
import { lower } from './story-api';

/**
 * The note that came with the last move back of a story, on every step: why it was sent back, by whom, when and from
 * where, so the person who has the story again does not have to remember the notification. It is amber, the colour of
 * something to act on, and goes when a later move comes without a remark.
 */
export function RemarkBanner({ move }: { move: MoveRemark }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const status = (value: ApiStatus) => t(`stories.status.${lower(value)}`);
  const offSite = move.toStatus === 'UNPUBLISHED';
  return (
    <section
      aria-label={t('story.remarkBanner.label')}
      className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900"
    >
      <CornerUpLeft
        aria-hidden="true"
        className="mt-1 size-4 shrink-0 text-amber-600"
      />
      <div className="flex min-w-0 flex-col gap-1">
        <b className="font-semibold">
          {offSite
            ? t('story.remarkBanner.takenOff')
            : t('story.remarkBanner.sentBack', {
                from: move.fromStatus ? status(move.fromStatus) : '',
                to: status(move.toStatus),
              })}
        </b>
        <p className="break-words whitespace-pre-wrap">{move.remark}</p>
        <span className="text-xs text-amber-700">
          {t('story.remarkBanner.by', {
            name: move.byName ?? '–',
            at: formatDateTime(move.at, language),
          })}
        </span>
      </div>
    </section>
  );
}
