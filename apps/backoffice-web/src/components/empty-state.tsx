import type { ReactNode } from 'react';

/** What a list or a section shows when there is nothing in it: a short title, a line of help, maybe an action. */
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <p className="text-sm font-semibold text-text">{title}</p>
      {description && (
        <p className="max-w-md text-sm text-text-muted">{description}</p>
      )}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
