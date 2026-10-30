import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

export interface Crumb {
  label: string;
  /** The last crumb, the page itself, has none */
  to?: string;
}

/**
 * The top of a screen: breadcrumbs ("Settings / Users"), the title, a line under it, and on the right the screen's
 * main action ("Add User").
 */
export function PageHeader({
  title,
  description,
  crumbs,
  action,
}: {
  title: string;
  description?: ReactNode;
  crumbs?: Crumb[];
  action?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    // Wraps on a narrow screen: the action goes under the title instead of squeezing it
    <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
      <div className="flex min-w-0 flex-col gap-1">
        {crumbs && crumbs.length > 0 && (
          <nav aria-label={t('common.breadcrumb')}>
            <ol className="flex items-center gap-1.5 text-xs text-text-muted">
              {crumbs.map((crumb, index) => (
                <li key={crumb.label} className="flex items-center gap-1.5">
                  {index > 0 && <span aria-hidden="true">/</span>}
                  {crumb.to ? (
                    <Link to={crumb.to} className="hover:text-text">
                      {crumb.label}
                    </Link>
                  ) : (
                    <span aria-current="page" className="text-text">
                      {crumb.label}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        )}
        <h1 className="text-page-title font-bold tracking-tight text-ink-soft">
          {title}
        </h1>
        {description && (
          <p className="text-[15px] leading-6 text-ink-soft">{description}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  );
}
