import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { Card } from '../../components/card';
import { ProgressBar } from '../../components/progress-bar';
import { QueryError } from '../../components/query-error';
import { Spinner } from '../../components/spinner';
import {
  describeMigrationError,
  failureKey,
  type Connection,
  useCancelMigrationCheck,
  useMigrationCheck,
} from './migration-api';
import { ImportStep } from './import-step';
import { ReportView } from './report-view';

/** Step 2: the check running in the background, then what it found. */
export function CheckStep({
  id,
  connection,
  onConnection,
  importId,
  onImportStarted,
  onBack,
  onAgain,
  again,
}: {
  id: string;
  connection: Connection;
  onConnection: (connection: Connection) => void;
  /** The import that followed this check, once started */
  importId: string | null;
  onImportStarted: (id: string) => void;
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
  // Something was added or mapped after this check: what it says is out of date until it is run again
  const [handled, setHandled] = useState<ReadonlySet<string>>(new Set());
  const changed = handled.size > 0;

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

      {status === 'DONE' && job.report && (
        <>
          {/* Once the import has started the report is out of date: what it would do is being done */}
          {!importId && (
            <ReportView
              report={job.report}
              fix={{
                connection,
                onConnection,
                handled,
                onChanged: (kind, name) =>
                  setHandled((now) => new Set(now).add(`${kind}:${name}`)),
              }}
            />
          )}
          {changed && !importId && (
            <Card className="flex max-w-3xl flex-col gap-3" tone="muted">
              <p role="status" className="text-[15px] text-text">
                {t('migration.fix.runAgain')}
              </p>
              <div>
                <Button loading={again} onClick={onAgain}>
                  {t('migration.check.again')}
                </Button>
              </div>
            </Card>
          )}
          {!changed && job.report.ready && (
            <ImportStep
              checkId={id}
              report={job.report}
              connection={connection}
              onConnection={onConnection}
              importId={importId}
              onStarted={onImportStarted}
              onBack={onBack}
              onAgain={onAgain}
              again={again}
            />
          )}
        </>
      )}

      {status !== 'RUNNING' && !importId && (
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={onBack}>
            {t('migration.check.change')}
          </Button>
          {!changed && (
            <Button loading={again} onClick={onAgain}>
              {t('migration.check.again')}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
