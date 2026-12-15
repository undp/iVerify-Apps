import type { MouseEvent, ReactNode } from 'react';
import { PHONE } from '../hooks/breakpoints';
import { useMediaQuery } from '../hooks/use-media-query';
import { cx } from './cx';
import { Skeleton } from './spinner';

export interface Column<Row> {
  key: string;
  /** The heading; leave it empty for the action column and give `srHeader` */
  header: ReactNode;
  srHeader?: string;
  cell: (row: Row) => ReactNode;
  /** Width and alignment classes for the column, e.g. 'w-40 text-right'. With `fixed`, a column with no width takes what is left. */
  className?: string;
}

/**
 * A table the way the lists of the design are drawn: a white card with rounded corners, a light heading row and rows
 * divided by a thin line. Pagination goes under it, outside the card. While `loading` it shows grey rows, and with no
 * rows it shows `empty`.
 *
 * By default a column is as wide as what is in it, so the columns move when the rows change (a long name, a longer
 * title). With `fixed` the widths come from the column classes and stay where they are; give every column but one a
 * width, and cut what does not fit in a cell short (`truncate`, `line-clamp-2`). `minWidth` keeps the free column from
 * being squeezed to nothing: below it the table scrolls sideways.
 *
 * On a phone there is no room for columns, so each row becomes a card: the first column as its title, the others under
 * it as a label and a value, and the column of the row's actions in the corner.
 *
 * With `onRowClick` a row can be opened by a click or a tap anywhere in it (not on a button or a link in it, such as the
 * row's menu, and not while text is being selected). The row itself is not a control for the keyboard or a screen reader: a
 * list that opens its rows also puts a real button in the row (its ID, say) that does the same, which Tab reaches and Enter
 * presses. Without `onRowClick` the rows do nothing, as before.
 */

/** Whether a click or a key press was meant for something inside the row (its menu, a link) and not for the row itself. */
const meantForAControl = (target: EventTarget | null): boolean =>
  target instanceof Element &&
  !!target.closest(
    'button, a, input, select, textarea, label, [role="menu"], [role="menuitem"], [data-no-row-click]',
  );

/** What makes a row open on a click or a tap; nothing when rows do not open. */
function rowOpening<Row>(
  row: Row,
  onRowClick: ((row: Row) => void) | undefined,
) {
  if (!onRowClick) return {};
  return {
    onClick: (event: MouseEvent) => {
      // A click that bubbled out of something shown elsewhere in the page for a part of the row (the menu) is not the row's
      if (!event.currentTarget.contains(event.target as Node)) return;
      if (event.defaultPrevented || meantForAControl(event.target)) return;
      // Someone selecting text to copy it is not asking to open the row
      if (window.getSelection()?.toString()) return;
      onRowClick(row);
    },
  };
}

const OPENABLE = 'cursor-pointer hover:bg-surface/70';

export function DataTable<Row>({
  columns,
  rows,
  rowId,
  label,
  loading = false,
  empty,
  loadingRows = 5,
  fixed = false,
  minWidth,
  onRowClick,
}: {
  columns: Column<Row>[];
  rows: Row[];
  rowId: (row: Row) => string;
  /** Names the table for screen readers */
  label: string;
  loading?: boolean;
  empty?: ReactNode;
  loadingRows?: number;
  /** Keep the widths of the columns the same whatever the rows hold */
  fixed?: boolean;
  /** For a `fixed` table: the narrowest it gets, as a class such as 'min-w-[64rem]' */
  minWidth?: string;
  /** Makes a row open when it is clicked or tapped; give the keyboard a button in the row that does the same */
  onRowClick?: (row: Row) => void;
}) {
  const phone = useMediaQuery(PHONE);
  const showEmpty = !loading && rows.length === 0;
  if (phone) {
    const [title, ...rest] = columns;
    const isAction = (column: Column<Row>) =>
      column.key === 'action' || !column.header;
    const details = rest.filter((column) => !isAction(column));
    const actions = rest.filter(isAction);
    return (
      <div className="overflow-hidden rounded-xl border border-line bg-white">
        <ul
          aria-label={label}
          aria-busy={loading || undefined}
          className="divide-y divide-line"
        >
          {loading &&
            Array.from({ length: loadingRows }, (_, index) => (
              <li key={index} className="flex flex-col gap-2 px-4 py-4">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-4 w-3/4" />
              </li>
            ))}
          {!loading &&
            rows.map((row) => (
              <li
                key={rowId(row)}
                className={cx(
                  'flex flex-col gap-3 px-4 py-4',
                  onRowClick && OPENABLE,
                )}
                {...rowOpening(row, onRowClick)}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 text-[14px] leading-5 font-medium text-ink-soft">
                    {title.cell(row)}
                  </div>
                  {actions.map((column) => (
                    <div key={column.key} className="shrink-0">
                      {column.cell(row)}
                    </div>
                  ))}
                </div>
                <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 text-[13px] leading-5">
                  {details.map((column) => (
                    <div key={column.key} className="contents">
                      <dt className="text-slate-500">{column.header}</dt>
                      <dd className="min-w-0 text-ink-soft [&_*]:max-w-full">
                        {column.cell(row)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          {showEmpty && <li>{empty}</li>}
        </ul>
      </div>
    );
  }
  return (
    <div className="relative overflow-x-auto rounded-xl border border-line bg-white">
      <table
        aria-label={label}
        aria-busy={loading || undefined}
        className={cx(
          'w-full border-collapse text-left text-sm',
          fixed && 'table-fixed',
          fixed && minWidth,
        )}
      >
        <thead>
          <tr className="bg-surface text-[13px] text-slate-500">
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={cx('px-6 py-3.5 font-normal', column.className)}
              >
                {column.header}
                {column.srHeader && (
                  <span className="sr-only">{column.srHeader}</span>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading &&
            Array.from({ length: loadingRows }, (_, index) => (
              <tr key={index} className="border-t border-line">
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={cx('px-6 py-5', column.className)}
                  >
                    <Skeleton className="h-4 w-3/4" />
                  </td>
                ))}
              </tr>
            ))}
          {!loading &&
            rows.map((row) => (
              <tr
                key={rowId(row)}
                className={cx(
                  'border-t border-line align-middle',
                  onRowClick && OPENABLE,
                )}
                {...rowOpening(row, onRowClick)}
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={cx(
                      'px-6 py-4 text-[14px] leading-5 text-ink-soft',
                      column.className,
                    )}
                  >
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          {showEmpty && (
            <tr className="border-t border-line">
              <td colSpan={columns.length}>{empty}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
