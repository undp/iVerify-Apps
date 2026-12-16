import type {
  InputHTMLAttributes,
  ReactNode,
  Ref,
  TextareaHTMLAttributes,
} from 'react';
import { cx } from './cx';

/** The look shared by every box a person types or chooses in: Select and DateRangeField use it too. */
export const fieldBox =
  'w-full rounded-md border border-line-strong bg-white text-sm text-text shadow-xs transition-colors placeholder:text-text-subtle hover:border-slate-400 focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-azure-200 aria-[invalid=true]:border-danger disabled:cursor-not-allowed disabled:bg-surface disabled:text-text-muted';

/** A one-line text box (40 px high), with an optional icon on the left. */
export function TextField({
  icon,
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & {
  icon?: ReactNode;
  ref?: Ref<HTMLInputElement>;
}) {
  const input = (
    <input
      className={cx(fieldBox, 'h-10 px-3', !!icon && 'pl-9', className)}
      {...rest}
    />
  );
  if (!icon) return input;
  return (
    <span className="relative block">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-text-subtle"
      >
        {icon}
      </span>
      {input}
    </span>
  );
}

/** A several-line text box. */
export function Textarea({
  className,
  rows = 3,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      rows={rows}
      className={cx(fieldBox, 'resize-y px-3 py-2.5 leading-5', className)}
      {...rest}
    />
  );
}
