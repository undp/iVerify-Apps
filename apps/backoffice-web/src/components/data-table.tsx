import type { ReactNode } from 'react';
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
 */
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
}) {
  const showEmpty = !loading && rows.length === 0;
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-white">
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
                className="border-t border-line align-middle"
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
