import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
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
 * (marked `data-filter-action`, which keeps its own size and sits at the right edge, in the last column when it fits
 * in one and in the last two when it does not) has moved to a row of its own. Each filter fills its column.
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
  const grid = useRef<HTMLDivElement>(null);
  const buttons = useRef<HTMLDivElement>(null);
  const [span, setSpan] = useState(2);
  // The buttons take one column when they fit in it, and two when they do not, so a free column beside the last
  // filters is used and the buttons are never left on a row of their own for want of room
  useLayoutEffect(() => {
    const element = grid.current;
    const cell = buttons.current;
    if (!fill || !element || !cell || typeof ResizeObserver === 'undefined') {
      return;
    }
    const measure = () => {
      const tracks = getComputedStyle(element)
        .gridTemplateColumns.split(' ')
        .map(parseFloat)
        .filter((width) => width > 0);
      if (tracks.length === 0) return;
      setSpan(
        tracks.length < 2 || cell.scrollWidth <= Math.min(...tracks) ? 1 : 2,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    observer.observe(cell);
    return () => observer.disconnect();
  });
  const clear = onClear && (
    <Button variant="secondary" className="h-10 gap-2" onClick={onClear}>
      <X aria-hidden="true" className="size-4" />
      {t('filterBar.clear')}
    </Button>
  );
  if (!phone || !search) {
    return (
      <div
        ref={grid}
        className={cx(
          fill
            ? // Every filter takes the width of its column, so the right edges line up whatever width each was given
              'grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] items-end gap-4 [&>*:not([data-filter-action])]:w-full! [&>*:not([data-filter-action])]:min-w-0'
            : 'flex flex-wrap items-end gap-4',
          className,
        )}
      >
        {search}
        {children}
        {(clear || actions) && (
          <div
            ref={buttons}
            data-filter-action
            style={fill ? { gridColumn: `span ${span} / -1` } : undefined}
            className={cx(
              'flex shrink-0 items-end gap-2',
              // The last column or two of the grid, so the buttons end at the right edge whatever the last row holds
              fill ? 'justify-self-end' : 'ml-auto',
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
