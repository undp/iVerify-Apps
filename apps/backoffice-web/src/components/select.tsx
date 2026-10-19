import * as RadixSelect from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';
import { cx } from './cx';
import { fieldBox } from './text-field';

export interface SelectOption {
  value: string;
  label: string;
}

// Radix does not allow an empty string as an item value, so "no choice" travels as this and leaves as ''
const NONE = '__none__';

/**
 * A drop-down list. `value` is '' when nothing is chosen, which shows the `placeholder`. With `emptyLabel` the list
 * starts with an entry that clears the choice ("All roles"), which is what the filters use.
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
        <RadixSelect.Value placeholder={placeholder} />
        <RadixSelect.Icon asChild>
          <ChevronDown aria-hidden="true" className="size-4 text-slate-500" />
        </RadixSelect.Icon>
      </RadixSelect.Trigger>
      <RadixSelect.Portal>
        <RadixSelect.Content
          position="popper"
          sideOffset={4}
          className="z-50 max-h-72 min-w-(--radix-select-trigger-width) overflow-hidden rounded-lg border border-line bg-white shadow-menu"
        >
          <RadixSelect.Viewport className="p-1">
            {items.map((option) => (
              <RadixSelect.Item
                key={option.value}
                value={option.value}
                className="flex cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2 text-sm text-text outline-none data-[highlighted]:bg-surface data-[state=checked]:font-medium data-[state=checked]:text-primary"
              >
                <RadixSelect.ItemText>{option.label}</RadixSelect.ItemText>
                <RadixSelect.ItemIndicator>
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
