import { cx } from './cx';

const tints = {
  pending: 'bg-stat-pending',
  progress: 'bg-stat-progress',
  review: 'bg-stat-review',
  published: 'bg-stat-published',
};

/** One of the four counters of the Dashboard: a tinted card with a small label, a big number and a caption. */
export function StatCard({
  tint,
  label,
  value,
  caption,
}: {
  tint: keyof typeof tints;
  label: string;
  value: number | string;
  caption: string;
}) {
  return (
    <div className={cx('flex flex-col gap-1 rounded-xl p-6', tints[tint])}>
      <p className="text-[11px] leading-4 font-semibold tracking-wider text-ink-soft uppercase">
        {label}
      </p>
      <p className="text-stat font-bold tracking-tight text-ink-soft">
        {value}
      </p>
      <p className="text-[13px] leading-5 text-ink-soft">{caption}</p>
    </div>
  );
}
