import { useTranslation } from 'react-i18next';
import { cx } from './cx';

/** A turning ring. Announces itself to screen readers as "Loading" unless a label is given. */
export function Spinner({
  className = 'size-5',
  label,
}: {
  className?: string;
  label?: string;
}) {
  const { t } = useTranslation();
  return (
    <span role="status" className="inline-flex">
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        className={cx('animate-spin text-primary', className)}
      >
        <circle
          cx="12"
          cy="12"
          r="9"
          stroke="currentColor"
          strokeWidth="3"
          opacity="0.2"
        />
        <path
          d="M21 12a9 9 0 0 0-9-9"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
      <span className="sr-only">{label ?? t('common.loading')}</span>
    </span>
  );
}

/** A grey placeholder block shown where content is still loading. */
export function Skeleton({ className = 'h-4 w-full' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx('block animate-pulse rounded-md bg-slate-100', className)}
    />
  );
}
