import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from './cx';

const PAGE_SIZES = [10, 25, 50];

const arrow =
  'flex size-6 items-center justify-center rounded border border-line-strong bg-white text-text disabled:cursor-not-allowed disabled:text-slate-300 enabled:hover:bg-surface';

/**
 * Under a list: "Showing 1-5 of 5" on the left, the rows per page in the middle, "Page 1 of 1" with the previous and
 * next arrows on the right. `page` counts from 1.
 */
export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}) {
  const { t } = useTranslation();
  const sizeId = useId();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav
      aria-label={t('common.pagination')}
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 text-xs text-text-muted"
    >
      <p>{t('common.showing', { from, to, total })}</p>
      <div className="flex items-center gap-3">
        <label htmlFor={sizeId}>{t('common.rowsPerPage')}</label>
        <select
          id={sizeId}
          value={pageSize}
          onChange={(event) => onPageSizeChange(Number(event.target.value))}
          className="h-7 rounded border border-line-strong bg-white px-2 text-xs text-text"
        >
          {PAGE_SIZES.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
      </div>
      <div className="ml-auto flex items-center gap-3">
        <button
          type="button"
          aria-label={t('common.previous')}
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className={arrow}
        >
          <ChevronLeft aria-hidden="true" className="size-3.5" />
        </button>
        <span className={cx('whitespace-nowrap')}>
          {t('common.page', { page, pages })}
        </span>
        <button
          type="button"
          aria-label={t('common.next')}
          disabled={page >= pages}
          onClick={() => onPageChange(page + 1)}
          className={arrow}
        >
          <ChevronRight aria-hidden="true" className="size-3.5" />
        </button>
      </div>
    </nav>
  );
}
