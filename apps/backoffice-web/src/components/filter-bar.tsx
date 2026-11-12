import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PHONE } from '../hooks/breakpoints';
import { useMediaQuery } from '../hooks/use-media-query';
import { Button } from './button';
import { cx } from './cx';
import { Dialog } from './dialog';
import { FormField } from './form-field';
import { TextField } from './text-field';

/**
 * The row of filters above a list: each is a small label over its control. With `fill` the filters share the width of
 * each row between them, so a row is never left with a gap at its end, for example when the button that saves the filters
 * (marked `data-filter-action`, which keeps its own size and always sits in the last two columns, at the right edge) has
 * moved to a row of its own.
 *
 * Given its `search` apart from the other filters (`children`), it keeps only the search box in the page on a phone,
 * with a square filter button beside it that opens the rest in a sheet, so the filters do not take the page. `actions`
 * (the Save filter button) go in the sheet with them, and `active` is how many filters are set, shown on the button.
 *
 * `onClear`, given while any filter or the search is set, adds a Clear filters button to the left of `actions`. With `fill`
 * the filters sit in equal columns that are at least 14rem wide and share the row between them, whatever the screen, so
 * a lone one on the last row keeps a column's width and is not stretched across the page.
 */
export function FilterBar({
  children,
  className,
  fill = false,
  search,
  actions,
  active = 0,
  onClear,
}: {
  children: ReactNode;
  className?: string;
  fill?: boolean;
  search?: ReactNode;
  actions?: ReactNode;
  active?: number;
  onClear?: () => void;
}) {
  const { t } = useTranslation();
  const phone = useMediaQuery(PHONE);
  const [open, setOpen] = useState(false);
  const clear = onClear && (
    <Button variant="secondary" className="h-10 gap-2" onClick={onClear}>
      <X aria-hidden="true" className="size-4" />
      {t('filterBar.clear')}
    </Button>
  );
  if (!phone || !search) {
    return (
      <div
        className={cx(
          fill
            ? 'grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] items-end gap-4 [&>*:not([data-filter-action])]:min-w-0'
            : 'flex flex-wrap items-end gap-4',
          className,
        )}
      >
        {search}
        {children}
        {(clear || actions) && (
          <div
            data-filter-action
            className={cx(
              'flex shrink-0 items-end gap-2',
              // The two last columns of the grid, so the buttons end at the right edge whatever the last row holds
              fill ? 'col-[span_2/-1] justify-self-end' : 'ml-auto',
            )}
          >
            {clear}
            {actions}
          </div>
        )}
      </div>
    );
  }
  const label = active
    ? t('filterBar.openActive', { count: active })
    : t('filterBar.open');
  return (
    <div className={cx('flex items-end gap-2', className)}>
      {search}
      <button
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={cx(
          'relative flex size-10 shrink-0 items-center justify-center rounded-md border shadow-xs transition-colors',
          active
            ? 'border-primary bg-primary-soft text-primary'
            : 'border-line-strong bg-white text-text hover:bg-surface',
        )}
      >
        <SlidersHorizontal aria-hidden="true" className="size-5" />
        {active > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-1.5 -right-1.5 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] leading-4 font-semibold text-white"
          >
            {active}
          </span>
        )}
      </button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={t('filterBar.title')}
        icon={<SlidersHorizontal />}
        footer={
          <>
            {clear}
            {actions}
            <Button onClick={() => setOpen(false)}>
              {t('filterBar.done')}
            </Button>
          </>
        }
      >
        {/* The controls have the widths they have in a row; here each takes the width of the sheet */}
        <div className="flex flex-col gap-4 [&>*]:w-full!">{children}</div>
      </Dialog>
    </div>
  );
}

/** The search box of a filter bar, with the label over it ("Search by name or email"); on a phone it fills its row. */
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
  const phone = useMediaQuery(PHONE);
  return (
    <FormField
      label={label}
      // The placeholder says what it is, and the search shares its row with the filter button
      hideLabel={phone}
      className={phone ? 'min-w-0 flex-1' : className}
    >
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
