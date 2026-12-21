import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { Card } from '../../components/card';
import { ProgressBar } from '../../components/progress-bar';
import { QueryError } from '../../components/query-error';
import { Spinner } from '../../components/spinner';
import {
  describeMigrationError,
  failureKey,
  useCancelMigrationCheck,
  useMigrationCheck,
} from './migration-api';
import { ReportView } from './report-view';

/** Step 2: the check running in the background, then what it found. */
export function CheckStep({
  id,
  onBack,
  onAgain,
  again,
}: {
  id: string;
  /** Back to the connection, to change something */
  onBack: () => void;
  /** Start the same check once more (after something was fixed) */
  onAgain: () => void;
  /** Whether starting again is under way */
  again: boolean;
}) {
  const { t } = useTranslation();
  const check = useMigrationCheck(id);
  const cancel = useCancelMigrationCheck();
  const job = check.data;
  const status = job?.status;

  if (check.isError) {
    return (
      <QueryError error={check.error} onRetry={() => void check.refetch()} />
    );
  }
  if (!job) {
    return <Spinner />;
  }

  return (
    <div className="flex flex-col gap-6">
      {status === 'RUNNING' && (
        <Card className="flex max-w-3xl flex-col gap-4">
          <p className="text-[15px] text-text">
            {t('migration.check.running', {
              read: job.read,
              total: job.total,
            })}
          </p>
          <ProgressBar
            value={job.read}
            max={Math.max(job.total, job.read, 1)}
            label={t('migration.check.progress')}
          />
          <div>
            <Button
              variant="secondary"
              loading={cancel.isPending}
              onClick={() => cancel.mutate(id)}
            >
              {t('migration.check.cancel')}
            </Button>
          </div>
          {cancel.isError && (
            <p role="alert" className="text-sm text-danger">
              {describeMigrationError(cancel.error, t)}
            </p>
          )}
        </Card>
      )}

      {status === 'FAILED' && (
        <Card className="flex max-w-3xl flex-col gap-4" tone="muted">
          <p role="alert" className="text-[15px] text-danger">
            {t(failureKey(job.failure))}
          </p>
        </Card>
      )}

      {status === 'CANCELLED' && (
        <Card className="max-w-3xl" tone="muted">
          <p className="text-[15px] text-text">
            {t('migration.check.cancelled')}
          </p>
        </Card>
      )}

      {status === 'DONE' && job.report && <ReportView report={job.report} />}

      {status !== 'RUNNING' && (
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={onBack}>
            {t('migration.check.change')}
          </Button>
          <Button loading={again} onClick={onAgain}>
            {t('migration.check.again')}
          </Button>
        </div>
      )}
    </div>
  );
}
