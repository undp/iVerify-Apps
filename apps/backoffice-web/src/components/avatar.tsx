import { cx } from './cx';

const initialsOf = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');

const sizes = {
  sm: 'size-9 text-xs',
  lg: 'size-20 text-3xl font-medium',
};

/** A person's initials in a light-blue circle; `muted` is the grey one of a deactivated account. */
export function Avatar({
  name,
  size = 'sm',
  muted = false,
}: {
  name: string;
  size?: keyof typeof sizes;
  muted?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'flex shrink-0 items-center justify-center rounded-full font-semibold tracking-wider',
        muted ? 'bg-slate-100 text-slate-500' : 'bg-ui-avatar text-primary',
        sizes[size],
      )}
    >
      {initialsOf(name)}
    </span>
  );
}
