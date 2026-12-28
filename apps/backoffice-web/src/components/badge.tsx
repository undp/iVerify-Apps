import type { ReactNode } from 'react';
import { cx } from './cx';

export type BadgeTone =
  'pending' | 'progress' | 'review' | 'published' | 'danger';

const tones: Record<BadgeTone, { box: string; dot: string }> = {
  pending: {
    box: 'bg-status-pending-bg text-status-pending-text',
    dot: 'bg-status-pending-dot',
  },
  progress: {
    box: 'bg-status-progress-bg text-status-progress-text',
    dot: 'bg-status-progress-dot',
  },
  review: {
    box: 'bg-status-review-bg text-status-review-text',
    dot: 'bg-status-review-dot',
  },
  published: {
    box: 'bg-status-published-bg text-status-published-text',
    dot: 'bg-status-published-dot',
  },
  danger: { box: 'bg-red-50 text-red-700', dot: 'bg-red-500' },
};

/** A small coloured pill, with a dot before its text. */
export function Badge({
  tone,
  dot = true,
  children,
  className,
}: {
  tone: BadgeTone;
  dot?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs leading-5 font-medium whitespace-nowrap',
        tones[tone].box,
        className,
      )}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={cx('size-1.5 rounded-full', tones[tone].dot)}
        />
      )}
      {children}
    </span>
  );
}

/** The statuses a story has, as the back office names them. */
export type StoryStatus =
  | 'pending'
  | 'in_progress'
  | 'ready_for_review'
  | 'final_approval'
  | 'published'
  | 'unpublished';

const statusTone: Record<StoryStatus, BadgeTone> = {
  pending: 'pending',
  in_progress: 'progress',
  ready_for_review: 'review',
  final_approval: 'review',
  published: 'published',
  unpublished: 'pending',
};

/** A story's status in the colour the design gives it. The words come from the caller, so they are translated. */
export function StatusBadge({
  status,
  children,
  dot = true,
  className,
}: {
  status: StoryStatus;
  children: ReactNode;
  dot?: boolean;
  className?: string;
}) {
  return (
    <Badge tone={statusTone[status]} dot={dot} className={className}>
      {children}
    </Badge>
  );
}

/** The grey tag beside a name: a role ("Supervisor") in a table. */
export function Chip({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    // A chip stays on one line; a name too long for the room it has is cut short, with the whole of it as a tip
    <span
      title={typeof children === 'string' ? children : undefined}
      className={cx(
        'inline-block max-w-full min-w-0 truncate rounded-md bg-slate-100 px-2 py-0.5 text-xs leading-5 text-text',
        className,
      )}
    >
      {children}
    </span>
  );
}

/** A story's category: an outlined pill. */
export function CategoryChip({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      title={typeof children === 'string' ? children : undefined}
      className={cx(
        'inline-block max-w-full min-w-0 truncate rounded-full border border-line-strong bg-white px-3 py-0.5 text-xs leading-5 text-text',
        className,
      )}
    >
      {children}
    </span>
  );
}
