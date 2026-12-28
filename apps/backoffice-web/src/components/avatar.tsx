import { useProtectedFile } from '../api/protected-file';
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
const boxes = { sm: 'size-9', lg: 'size-20' };

/**
 * A person's picture in a circle, or their initials in a light-blue one while they have none (or while it loads);
 * `muted` is the grey one of a deactivated account. The picture is an address on this API, which needs the sign-in.
 */
export function Avatar({
  name,
  size = 'sm',
  muted = false,
  src,
}: {
  name: string;
  size?: keyof typeof sizes;
  muted?: boolean;
  /** Where the person's picture is read (`avatarUrl`), if they have one */
  src?: string | null;
}) {
  const picture = useProtectedFile(src ?? null);
  if (picture) {
    return (
      <img
        src={picture.url}
        alt=""
        className={cx(
          'shrink-0 rounded-full object-cover',
          boxes[size],
          muted && 'opacity-60 grayscale',
        )}
      />
    );
  }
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
