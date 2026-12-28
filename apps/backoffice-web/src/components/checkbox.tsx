import * as RadixCheckbox from '@radix-ui/react-checkbox';
import { Check } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { cx } from './cx';

/**
 * A checkbox, with its label beside it when `label` is given (a checklist item); without one, give it an
 * `aria-label` (a cell of the permission grid).
 */
export function Checkbox({
  checked,
  onCheckedChange,
  label,
  disabled,
  className,
  ...aria
}: {
  checked: boolean;
  onCheckedChange?: (checked: boolean) => void;
  label?: ReactNode;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
}) {
  const id = useId();
  const box = (
    <RadixCheckbox.Root
      id={id}
      checked={checked}
      onCheckedChange={(next) => onCheckedChange?.(next === true)}
      disabled={disabled}
      className={cx(
        'flex size-[18px] shrink-0 items-center justify-center rounded-[4px] border border-line-strong bg-white transition-colors data-[state=checked]:border-primary data-[state=checked]:bg-primary disabled:cursor-not-allowed disabled:opacity-50',
        !label && className,
      )}
      {...aria}
    >
      <RadixCheckbox.Indicator>
        <Check
          aria-hidden="true"
          className="size-3.5 text-white"
          strokeWidth={3}
        />
      </RadixCheckbox.Indicator>
    </RadixCheckbox.Root>
  );
  if (!label) return box;
  return (
    <div className={cx('flex items-start gap-3', className)}>
      <span className="pt-px">{box}</span>
      <label htmlFor={id} className="text-sm leading-5 text-text">
        {label}
      </label>
    </div>
  );
}
