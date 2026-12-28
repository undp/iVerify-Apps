import type { ReactNode } from 'react';
import { cx } from './cx';

/** A white box with a thin border and rounded corners: the container of a section on a screen. */
export function Card({
  children,
  className,
  tone = 'plain',
}: {
  children: ReactNode;
  className?: string;
  /** `muted` is the light grey of the editorial criteria; `plain` is white */
  tone?: 'plain' | 'muted';
}) {
  return (
    <section
      className={cx(
        'rounded-xl border border-line p-6',
        tone === 'muted' ? 'bg-surface' : 'bg-white',
        className,
      )}
    >
      {children}
    </section>
  );
}

/** The small capital heading inside a card: "RESEARCH DETAILS", "FACT CHECK REQUEST". */
export function CardEyebrow({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <h3
      className={cx(
        'text-[13px] font-semibold tracking-wider text-text-muted uppercase',
        className,
      )}
    >
      {children}
    </h3>
  );
}

/** A card's own title, in sentence case ("Classification", "Approval trail"), with an optional line under it. */
export function CardTitle({
  children,
  hint,
  action,
}: {
  children: ReactNode;
  hint?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h3 className="text-base font-semibold text-text">{children}</h3>
        {hint && <p className="text-[13px] text-text-muted">{hint}</p>}
      </div>
      {action}
    </div>
  );
}

/** Label on the left and value on the right, one pair per line ("Intake ID  INT-2026-0412"). */
export function DetailList({
  items,
  className,
}: {
  items: { label: string; value: ReactNode }[];
  className?: string;
}) {
  return (
    <dl className={cx('flex flex-col gap-3 text-[13px]', className)}>
      {items.map((item) => (
        <div key={item.label} className="flex justify-between gap-4">
          <dt className="text-text-muted">{item.label}</dt>
          <dd className="text-right text-text">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A tinted box for a quoted or summarised piece of content ("INT-2026-0411 ... the description"). */
export function SummaryBox({
  children,
  tone = 'plain',
  className,
}: {
  children: ReactNode;
  tone?: 'plain' | 'danger' | 'notice' | 'info';
  className?: string;
}) {
  const tones = {
    plain: 'border-line bg-surface',
    danger: 'border-red-100 bg-red-50',
    notice: 'border-amber-200 bg-amber-50',
    info: 'border-indigo-100 bg-indigo-50/60',
  };
  return (
    <div
      className={cx('rounded-lg border p-4 text-sm', tones[tone], className)}
    >
      {children}
    </div>
  );
}
