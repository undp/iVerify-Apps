import { Lock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Tooltip } from '../../components/tooltip';

/**
 * Who has a story, when that can no longer be changed (it is published or taken off the site, or archived): the name with
 * a small lock, and the reason, so that nobody wonders where the drop-down went. The reason is a hover hint, and also
 * written for screen readers. With `tip` the hint is the styled one of the page (for a place with room); without it a
 * plain `title`, which a table that scrolls cannot cut off.
 */
export function LockedAssignee({
  name,
  archived = false,
  tip = false,
}: {
  name?: string | null;
  archived?: boolean;
  tip?: boolean;
}) {
  const { t } = useTranslation();
  const reason = t(
    archived ? 'stories.assigneeLockedArchived' : 'stories.assigneeLocked',
  );
  const shown = (
    <span
      className="inline-flex max-w-full items-center gap-1.5"
      title={tip ? undefined : reason}
    >
      <span className="truncate">{name ?? t('stories.unassigned')}</span>
      <Lock aria-hidden="true" className="size-3.5 shrink-0 text-text-subtle" />
      <span className="sr-only">{reason}</span>
    </span>
  );
  return tip ? (
    <Tooltip content={reason} align="end">
      {shown}
    </Tooltip>
  ) : (
    shown
  );
}
