import * as RadixSelect from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { Avatar } from './avatar';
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
  /**
   * Makes the option a profile card in the list: the person's picture (their initials while they have none) before
   * the label, with the description under it. Present, even with `src` null, for a person; absent for any other option.
   */
  avatar?: { src?: string | null };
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
  // Radix mounts the options of a closed list too, so the pictures are asked for only once the list has been opened
  const [opened, setOpened] = useState(false);
  const items = emptyLabel
    ? [{ value: NONE, label: emptyLabel }, ...options]
    : options;
  return (
    <RadixSelect.Root
      value={value === '' ? (emptyLabel ? NONE : '') : value}
      onValueChange={(next) => onValueChange(next === NONE ? '' : next)}
      onOpenChange={(open) => open && setOpened(true)}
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
                className={cx(
                  'flex cursor-pointer items-center justify-between gap-3 rounded-md px-3 text-sm text-text outline-none data-[highlighted]:bg-surface data-[state=checked]:font-medium data-[state=checked]:text-primary',
                  option.avatar ? 'py-1.5' : 'py-2',
                )}
              >
                {option.avatar && (
                  <Avatar
                    name={option.label}
                    src={opened ? option.avatar.src : null}
                    size="sm"
                  />
                )}
                <span
                  className={cx(
                    'flex min-w-0 flex-1 gap-2',
                    option.avatar
                      ? 'flex-col items-stretch gap-0'
                      : 'items-baseline',
                  )}
                >
                  {/* Only this is shown in the box once the option is chosen */}
                  <span className={cx(option.avatar && 'break-words')}>
                    <RadixSelect.ItemText>{option.label}</RadixSelect.ItemText>
                  </span>
                  {option.description && (
                    <span
                      aria-hidden="true"
                      className={cx(
                        'truncate text-xs font-normal text-text-muted',
                        !option.avatar && 'max-w-[45%] shrink-0',
                      )}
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
