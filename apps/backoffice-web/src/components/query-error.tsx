import { useTranslation } from 'react-i18next';
import { describeError } from '../api/errors';
import { Button } from './button';
import { EmptyState } from './empty-state';

/** What a list or a screen shows when its data could not be loaded: what went wrong, and a button to try again. */
export function QueryError({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div role="alert">
      <EmptyState
        title={t('errors.loadFailed')}
        description={describeError(error, t)}
        action={
          <Button variant="secondary" onClick={onRetry}>
            {t('common.tryAgain')}
          </Button>
        }
      />
    </div>
  );
}
