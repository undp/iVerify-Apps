import type { ReactNode } from 'react';
import { cx } from './cx';
import { Skeleton } from './spinner';

export interface Column<Row> {
  key: string;
  /** The heading; leave it empty for the action column and give `srHeader` */
  header: ReactNode;
  srHeader?: string;
  cell: (row: Row) => ReactNode;
  /** Width and alignment classes for the column, e.g. 'w-40 text-right' */
  className?: string;
}

/**
 * A table the way the lists of the design are drawn: a white card with rounded corners, a light heading row and rows
 * divided by a thin line. Pagination goes under it, outside the card. While `loading` it shows grey rows, and with no
 * rows it shows `empty`.
 */
export function DataTable<Row>({
  columns,
  rows,
  rowId,
  label,
  loading = false,
  empty,
  loadingRows = 5,
}: {
  columns: Column<Row>[];
  rows: Row[];
  rowId: (row: Row) => string;
  /** Names the table for screen readers */
  label: string;
  loading?: boolean;
  empty?: ReactNode;
  loadingRows?: number;
}) {
  const showEmpty = !loading && rows.length === 0;
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-white">
      <table
        aria-label={label}
        aria-busy={loading || undefined}
        className="w-full border-collapse text-left text-sm"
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
