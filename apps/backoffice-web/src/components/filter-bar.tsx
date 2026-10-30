import { Search } from 'lucide-react';
import type { ReactNode } from 'react';
import { cx } from './cx';
import { FormField } from './form-field';
import { TextField } from './text-field';

/**
 * The row of filters above a list: each is a small label over its control. With `fill` the filters share the width of
 * each row between them, so a row is never left with a gap at its end, for example when the button that saves the filters
 * (marked `data-filter-action`, which keeps its own size and sits at the end) has moved to a row of its own.
 */
export function FilterBar({
  children,
  className,
  fill = false,
}: {
  children: ReactNode;
  className?: string;
  fill?: boolean;
}) {
  return (
    <div
      className={cx(
        'flex flex-wrap items-end gap-4',
        fill &&
          '[&>*:not([data-filter-action])]:min-w-56 [&>*:not([data-filter-action])]:flex-1',
        className,
      )}
    >
      {children}
    </div>
  );
}

/** The search box of a filter bar, with the label over it ("Search by name or email"). */
export function SearchFilter({
  label,
  placeholder,
  value,
  onChange,
  className = 'w-72',
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <FormField label={label} className={className}>
      {(control) => (
        <TextField
          {...control}
          type="search"
          icon={<Search className="size-4" />}
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </FormField>
  );
}
