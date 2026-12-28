import type { ButtonHTMLAttributes } from 'react';
import { cx } from './cx';
import { Spinner } from './spinner';

export type ButtonVariant =
  'primary' | 'secondary' | 'danger' | 'dangerOutline' | 'link';
export type ButtonSize = 'md' | 'sm';

const base =
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-white shadow-primary hover:bg-primary-hover',
  secondary:
    'border border-line-strong bg-white text-text shadow-xs hover:bg-surface',
  danger: 'bg-danger text-white shadow-xs hover:bg-red-600',
  dangerOutline:
    'border border-red-300 bg-white text-danger hover:bg-red-50 disabled:border-line disabled:text-text-subtle',
  link: 'h-auto px-0 text-primary hover:underline',
};

const sizes: Record<ButtonSize, string> = {
  md: 'h-9 px-4',
  sm: 'h-8 px-3',
};

/** The buttons of the design: the blue primary one, the white outlined one, the red one and the plain link. */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner and refuses clicks, for the time a request is running */
  loading?: boolean;
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        base,
        variants[variant],
        variant !== 'link' && sizes[size],
        className,
      )}
      {...rest}
    >
      {loading && <Spinner className="size-4 text-current" />}
      {children}
    </button>
  );
}
