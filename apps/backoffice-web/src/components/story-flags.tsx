import { Flag } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cx } from './cx';

/**
 * The risk flags of a story as small amber chips ("Sensitive", "Manipulation suspected"), each written in the person's
 * language. Nothing is drawn for a story without flags.
 */
export function StoryFlags({
  flags,
  className,
}: {
  flags: readonly string[];
  className?: string;
}) {
  const { t } = useTranslation();
  if (!flags.length) return null;
  return (
    <ul
      aria-label={t('stories.flags.label')}
      className={cx('flex flex-wrap items-center gap-1.5', className)}
    >
      {flags.map((flag) => (
        <li key={flag}>
          <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs leading-5 font-medium whitespace-nowrap text-amber-900">
            <Flag aria-hidden="true" className="size-3 text-amber-600" />
            {t(`stories.flags.${flag}`, { defaultValue: flag })}
          </span>
        </li>
      ))}
    </ul>
  );
}
