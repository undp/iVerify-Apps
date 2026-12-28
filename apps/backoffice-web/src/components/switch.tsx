import { cx } from './cx';

/** An on/off switch (design: the tipline's on/off switches): a track with a knob, announced as a switch with its state. */
export function Switch({
  checked,
  onCheckedChange,
  disabled,
  ...rest
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  'aria-label'?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cx(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'bg-primary' : 'bg-slate-200',
      )}
      {...rest}
    >
      <span
        aria-hidden="true"
        className={cx(
          'size-5 rounded-full bg-white shadow-xs transition-transform',
          checked ? 'translate-x-[22px]' : 'translate-x-0.5',
        )}
      />
    </button>
  );
}
