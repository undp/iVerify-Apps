import * as RadixSelect from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';
import { cx } from './cx';
import { fieldBox } from './text-field';

export interface SelectOption {
  value: string;
  label: string;
  /**
   * A few words beside the label in the list, such as a person's role. They are only in the list: once the option is
   * chosen the box shows the label alone. A screen reader hears them after the label.
   */
  description?: string;
}

// Radix does not allow an empty string as an item value, so "no choice" travels as this and leaves as ''
const NONE = '__none__';

/**
 * A drop-down list. `value` is '' when nothing is chosen, which shows the `placeholder`. With `emptyLabel` the list
 * starts with an entry that clears the choice ("All roles"), which is what the filters use. An option can have a
 * `description`, shown in muted type beside its label in the list.
 */
export function Select({
  value,
  onValueChange,
  options,
  placeholder,
  emptyLabel,
  disabled,
  className,
  ...aria
}: {
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  emptyLabel?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  'aria-label'?: string;
}) {
  const items = emptyLabel
    ? [{ value: NONE, label: emptyLabel }, ...options]
    : options;
  return (
    <RadixSelect.Root
      value={value === '' ? (emptyLabel ? NONE : '') : value}
      onValueChange={(next) => onValueChange(next === NONE ? '' : next)}
      disabled={disabled}
    >
      <RadixSelect.Trigger
        className={cx(
          fieldBox,
          'flex h-10 items-center justify-between gap-2 px-3 text-left whitespace-nowrap data-[placeholder]:text-text-subtle',
          className,
        )}
        {...aria}
      >
        {/* A label longer than the box is cut short rather than pushed out of it */}
        <RadixSelect.Value
          placeholder={placeholder}
          className="min-w-0 truncate"
        />
        <RadixSelect.Icon asChild>
          <ChevronDown aria-hidden="true" className="size-4 text-slate-500" />
        </RadixSelect.Icon>
      </RadixSelect.Trigger>
      <RadixSelect.Portal>
        <RadixSelect.Content
          position="popper"
          sideOffset={4}
          className="z-50 max-h-72 max-w-[min(26rem,calc(100vw-2rem))] min-w-(--radix-select-trigger-width) overflow-hidden rounded-lg border border-line bg-white shadow-menu"
        >
          <RadixSelect.Viewport className="p-1">
            {items.map((option) => (
              <RadixSelect.Item
                key={option.value}
                value={option.value}
                // A name or a role too long for the list is cut short; the whole is in the hint. Radix names an option by
                // its text alone, so with a description the name is given here, for a screen reader to read it all
                title={
                  option.description
                    ? `${option.label}, ${option.description}`
                    : undefined
                }
                {...(option.description
                  ? {
                      'aria-labelledby': undefined,
                      'aria-label': `${option.label}, ${option.description}`,
                    }
                  : {})}
                className="flex cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2 text-sm text-text outline-none data-[highlighted]:bg-surface data-[state=checked]:font-medium data-[state=checked]:text-primary"
              >
                <span className="flex min-w-0 flex-1 items-baseline gap-2">
                  {/* Only this is shown in the box once the option is chosen */}
                  <RadixSelect.ItemText>{option.label}</RadixSelect.ItemText>
                  {option.description && (
                    <span
                      aria-hidden="true"
                      className="max-w-[45%] shrink-0 truncate text-xs font-normal text-text-muted"
                    >
                      {option.description}
                    </span>
                  )}
                </span>
                <RadixSelect.ItemIndicator className="shrink-0">
                  <Check aria-hidden="true" className="size-4" />
                </RadixSelect.ItemIndicator>
              </RadixSelect.Item>
            ))}
          </RadixSelect.Viewport>
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
  );
}
