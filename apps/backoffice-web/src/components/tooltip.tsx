import { useId, type ReactNode } from 'react';
import { cx } from './cx';

/**
 * A short hint that shows when the pointer is over what it wraps, or when it has the keyboard focus. It also works for a
 * disabled button, which gets no pointer events of its own: the hint hangs on the wrapper. With no `content` it wraps
 * nothing and adds nothing.
 */
export function Tooltip({
  content,
  children,
  align = 'center',
  className,
}: {
  content?: ReactNode;
  children: ReactNode;
  /** Which edge of what it wraps the hint lines up with: use `end` for something at the right edge of a box */
  align?: 'start' | 'center' | 'end';
  className?: string;
}) {
  const id = useId();
  // The same elements whether or not there is a hint, so that what is wrapped is not remounted when the hint goes away
  return (
    <span
      className={cx('group/tip relative inline-flex', className)}
      // The wrapper takes the focus, since a disabled button cannot
      tabIndex={content ? 0 : undefined}
      aria-describedby={content ? id : undefined}
    >
      <span className={cx('inline-flex', !!content && 'pointer-events-none')}>
        {children}
      </span>
      {content && (
        <span
          id={id}
          role="tooltip"
          className={cx(
            'pointer-events-none invisible absolute bottom-full z-50 mb-2 w-max max-w-64 rounded-md bg-slate-900 px-3 py-2 text-left text-xs leading-5 font-normal whitespace-normal text-white opacity-0 shadow-menu transition-opacity',
            'group-hover/tip:visible group-hover/tip:opacity-100 group-focus-visible/tip:visible group-focus-visible/tip:opacity-100',
            align === 'start' && 'left-0',
            align === 'center' && 'left-1/2 -translate-x-1/2',
            align === 'end' && 'right-0',
          )}
        >
          {content}
        </span>
      )}
    </span>
  );
}
