import * as RadioGroup from '@radix-ui/react-radio-group';
import type { ReactNode } from 'react';
import { cx } from './cx';

export interface RadioCardOption {
  value: string;
  label: ReactNode;
  description?: ReactNode;
  /** Something drawn before the text: a verdict gauge, a ratio outline */
  leading?: ReactNode;
}

/**
 * A set of choices drawn as cards, of which one is chosen: the verdict in the editorial review, the image ratio in
 * the story settings. The chosen card gets the blue border.
 */
export function RadioCards({
  value,
  onValueChange,
  options,
  label,
  columns = 1,
  variant = 'radio',
  disabled,
  required,
  invalid,
  describedBy,
  className,
}: {
  value: string;
  onValueChange: (value: string) => void;
  options: RadioCardOption[];
  label: string;
  columns?: 1 | 2;
  /** `radio` shows the round radio button at the left; `plain` shows the card alone */
  variant?: 'radio' | 'plain';
  /** Shown but not changeable, for people who may only look */
  disabled?: boolean;
  /** Tells screen readers that a choice is needed, when it is */
  required?: boolean;
  /** Tells screen readers that the choice that was made, or none, is not accepted */
  invalid?: boolean;
  /** The ids (separated by spaces) of the text that explains the choice or says what is wrong with it */
  describedBy?: string;
  className?: string;
}) {
  return (
    <RadioGroup.Root
      disabled={disabled}
      required={required}
      aria-invalid={invalid ? true : undefined}
      aria-describedby={describedBy}
      value={value}
      onValueChange={onValueChange}
      aria-label={label}
      className={cx(
        'grid gap-3',
        columns === 2 ? 'grid-cols-2' : 'grid-cols-1',
        className,
      )}
    >
      {options.map((option) => (
        <RadioGroup.Item
          key={option.value}
          value={option.value}
          className="group flex items-start gap-3 rounded-lg border border-line-strong bg-white p-3 text-left transition-colors hover:border-slate-400 data-[state=checked]:border-2 data-[state=checked]:border-primary data-[state=checked]:p-[11px]"
        >
          {variant === 'radio' && (
            <span
              aria-hidden="true"
              className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-line-strong group-data-[state=checked]:border-primary"
            >
              <RadioGroup.Indicator className="size-2 rounded-full bg-primary" />
            </span>
          )}
          {option.leading}
          <span className="flex min-w-0 flex-col">
            <span className="text-sm font-medium text-text">
              {option.label}
            </span>
            {option.description && (
              <span className="text-xs text-text-muted">
                {option.description}
              </span>
            )}
          </span>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
