import { Search } from 'lucide-react';
import type { ReactNode } from 'react';
import { cx } from './cx';
import { FormField } from './form-field';
import { TextField } from './text-field';

/** The row of filters above a list: each is a small label over its control. */
export function FilterBar({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx('flex flex-wrap items-end gap-4', className)}>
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
