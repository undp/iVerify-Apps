import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  monthWeeks,
  ordered,
  parseDateString,
  presetOf,
  PRESETS,
  presetRange,
  toDateString,
} from '../lib/date-range';
import { cx } from './cx';
import { fieldBox } from './text-field';

export interface DateRange {
  /** YYYY-MM-DD, or '' when not set */
  from: string;
  to: string;
}

/**
 * The time period filter: a button showing the period, which opens shortcuts (last day, week, two weeks, month) beside
 * a calendar. Two clicks on the calendar, first day and last day, make a period; a shortcut or "Any time" sets or clears it.
 */
export function DateRangeField({
  value,
  onChange,
  className,
  id,
}: {
  /** Ties the label of a FormField to the button */
  id?: string;
  value: DateRange;
  onChange: (value: DateRange) => void;
  className?: string;
}) {
  const { t, i18n } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  // How far the panel is moved so that all of it is on the screen, and whether it opens upwards for want of room below
  const [fit, setFit] = useState({ x: 0, up: false });
  // The first day of a period that has been clicked while the last is still to come
  const [picking, setPicking] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [cursor, setCursor] = useState(() => monthOf(value.from));

  const close = () => {
    setOpen(false);
    setPicking(null);
    setHover(null);
  };

  useEffect(() => {
    if (!open) return;
    const outside = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) {
        setOpen(false);
        setPicking(null);
        setHover(null);
      }
    };
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, [open]);

  // The panel is pinned to the right edge of the button and grows to the left, away from the edge of the screen the filters
  // sit against. Only when that would put its left side off the screen (a button near the left) is it moved back in.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const box = panel.current;
      const anchor = root.current;
      if (!box || !anchor) return;
      const margin = 8;
      const around = anchor.getBoundingClientRect();
      const width = box.offsetWidth;
      const height = box.offsetHeight;
      // The width without the scrollbar of the page, which the panel must not run under
      const visible = document.documentElement.clientWidth || window.innerWidth;
      const left = around.right - width;
      const x =
        left < margin
          ? Math.min(margin - left, visible - margin - around.right)
          : 0;
      const below = around.bottom + 8 + height;
      const above = around.top - 8 - height;
      setFit({
        x,
        // Inside a window (the filters of a phone) upwards would be cut off by its top, while downwards the window scrolls
        up:
          !anchor.closest('[role="dialog"]') &&
          below > window.innerHeight - margin &&
          above >= margin,
      });
    };
    place();
    // In a window that scrolls, bring the calendar into sight
    if (root.current?.closest('[role="dialog"]'))
      panel.current?.scrollIntoView({ block: 'nearest' });
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [open, cursor]);

  const language = i18n.language;
  const dayFormat = useMemo(
    () =>
      new Intl.DateTimeFormat(language, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
    [language],
  );
  const monthFormat = useMemo(
    () => new Intl.DateTimeFormat(language, { month: 'long', year: 'numeric' }),
    [language],
  );
  const weekdays = useMemo(() => {
    const format = new Intl.DateTimeFormat(language, { weekday: 'short' });
    // 5 January 2026 was a Monday
    return Array.from({ length: 7 }, (_, i) =>
      format.format(new Date(2026, 0, 5 + i)),
    );
  }, [language]);

  const show = (text: string) => {
    const date = parseDateString(text);
    return date ? dayFormat.format(date) : text;
  };
  const summary =
    value.from && value.to
      ? `${show(value.from)} – ${show(value.to)}`
      : value.from
        ? t('common.period.since', { date: show(value.from) })
        : value.to
          ? t('common.period.until', { date: show(value.to) })
          : t('common.period.anyTime');

  const shortcut = presetOf(value);
  const today = toDateString(new Date());
  // What the calendar paints: the period that is set, or the one being picked
  const shown = picking
    ? ordered(picking, hover ?? picking)
    : { from: value.from, to: value.to || value.from };

  const pick = (day: string) => {
    if (!picking) {
      setPicking(day);
      return;
    }
    onChange(ordered(picking, day));
    close();
  };

  const move = (months: number) =>
    setCursor(
      (current) =>
        new Date(current.getFullYear(), current.getMonth() + months, 1),
    );

  return (
    <div
      ref={root}
      className={cx('relative', className)}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          close();
        }
      }}
    >
      <button
        type="button"
        id={id}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          if (!open) setCursor(monthOf(value.from));
          if (open) close();
          else setOpen(true);
        }}
        className={cx(
          fieldBox,
          'flex h-10 w-full min-w-[min(15rem,100%)] items-center gap-3 px-3 text-left',
          !value.from && !value.to && 'text-text-subtle',
        )}
      >
        <Calendar
          aria-hidden="true"
          className="size-4 shrink-0 text-slate-500"
        />
        <span className="truncate">{summary}</span>
      </button>

      {open && (
        <div
          ref={panel}
          role="dialog"
          aria-label={t('common.period.choose')}
          style={{ transform: `translateX(${fit.x}px)` }}
          className={cx(
            'absolute right-0 z-30 flex max-w-[calc(100vw-1rem)] flex-col gap-4 rounded-lg border border-line bg-white p-4 shadow-menu sm:flex-row',
            fit.up ? 'bottom-full mb-2' : 'top-full mt-2',
          )}
        >
          <div className="flex flex-row flex-wrap gap-1.5 sm:w-36 sm:flex-col">
            {PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                aria-pressed={shortcut === preset}
                onClick={() => {
                  onChange(presetRange(preset));
                  close();
                }}
                className={cx(
                  'rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-surface',
                  shortcut === preset
                    ? 'bg-azure-50 font-medium text-primary'
                    : 'text-text',
                )}
              >
                {t(`common.period.presets.${preset}`)}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                onChange({ from: '', to: '' });
                close();
              }}
              className="rounded-md px-3 py-2 text-left text-sm text-text-muted transition-colors hover:bg-surface sm:mt-2 sm:border-t sm:border-line sm:pt-3"
            >
              {t('common.period.anyTime')}
            </button>
          </div>

          <div className="flex w-[17.5rem] flex-col gap-2">
            <div className="flex items-center justify-between">
              <button
                type="button"
                aria-label={t('common.period.previousMonth')}
                onClick={() => move(-1)}
                className="rounded-md p-1.5 text-text-muted hover:bg-surface"
              >
                <ChevronLeft aria-hidden="true" className="size-4" />
              </button>
              <span
                aria-live="polite"
                className="text-sm font-semibold text-text"
              >
                {monthFormat.format(cursor)}
              </span>
              <button
                type="button"
                aria-label={t('common.period.nextMonth')}
                onClick={() => move(1)}
                className="rounded-md p-1.5 text-text-muted hover:bg-surface"
              >
                <ChevronRight aria-hidden="true" className="size-4" />
              </button>
            </div>
            <div className="grid grid-cols-7 text-center text-[11px] font-medium text-text-subtle">
              {weekdays.map((name) => (
                <span key={name} className="py-1">
                  {name}
                </span>
              ))}
            </div>
            <div
              role="grid"
              aria-label={monthFormat.format(cursor)}
              className="flex flex-col gap-0.5"
              onMouseLeave={() => setHover(null)}
            >
              {monthWeeks(cursor.getFullYear(), cursor.getMonth()).map(
                (week, index) => (
                  <div key={index} role="row" className="grid grid-cols-7">
                    {week.map((date, cell) => {
                      if (!date) return <span key={cell} role="gridcell" />;
                      const day = toDateString(date);
                      const isEnd = day === shown.from || day === shown.to;
                      const inside =
                        !!shown.from &&
                        day >= shown.from &&
                        day <= (shown.to || shown.from);
                      return (
                        <span key={cell} role="gridcell" className="p-px">
                          <button
                            type="button"
                            aria-label={dayFormat.format(date)}
                            aria-pressed={isEnd}
                            aria-current={day === today ? 'date' : undefined}
                            onClick={() => pick(day)}
                            onMouseEnter={() => picking && setHover(day)}
                            className={cx(
                              'flex h-8 w-full items-center justify-center rounded-md text-sm transition-colors',
                              isEnd
                                ? 'bg-primary font-medium text-white'
                                : inside
                                  ? 'bg-azure-100 text-text'
                                  : 'text-text hover:bg-surface',
                              day === today &&
                                !isEnd &&
                                'font-semibold text-primary',
                            )}
                          >
                            {date.getDate()}
                          </button>
                        </span>
                      );
                    })}
                  </div>
                ),
              )}
            </div>
            <p className="text-xs text-text-muted" aria-live="polite">
              {picking
                ? t('common.period.pickLast', { date: show(picking) })
                : t('common.period.pickFirst')}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/** The first of the month the calendar opens on: the one the period starts in, or this month. */
function monthOf(from: string): Date {
  const date = parseDateString(from) ?? new Date();
  return new Date(date.getFullYear(), date.getMonth(), 1);
}
