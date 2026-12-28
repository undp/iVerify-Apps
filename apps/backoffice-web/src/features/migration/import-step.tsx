import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { Card, CardEyebrow } from '../../components/card';
import { Checkbox } from '../../components/checkbox';
import { ProgressBar } from '../../components/progress-bar';
import { QueryError } from '../../components/query-error';
import { Spinner } from '../../components/spinner';
import {
  describeMigrationError,
  useCancelMigrationImport,
  useMigrationImport,
  useMigrationSetup,
  useStartMigrationImport,
  type Connection,
  type MigrationReport,
} from './migration-api';

/** Starts the import that follows a clean check, and shows how it goes. */
export function ImportStep({
  checkId,
  report,
  connection,
  onConnection,
  importId,
  onStarted,
  onBack,
  onAgain,
  again,
}: {
  checkId: string;
  report: MigrationReport;
  connection: Connection;
  onConnection: (connection: Connection) => void;
  importId: string | null;
  onStarted: (id: string) => void;
  onBack: () => void;
  onAgain: () => void;
  again: boolean;
}) {
  const { t } = useTranslation();
  const setup = useMigrationSetup();
  const start = useStartMigrationImport();
  const [acknowledged, setAcknowledged] = useState(false);

  if (importId) {
    return (
      <ImportProgress
        id={importId}
        onBack={onBack}
        onAgain={onAgain}
        again={again}
      />
    );
  }

  const left = report.cannotImport;
  const needsAcknowledgement = left > 0 && !acknowledged;
  const canPictures = !!setup.data?.storageConfigured && report.withPicture > 0;

  return (
    <Card className="flex max-w-3xl flex-col gap-4">
      <CardEyebrow>{t('migration.import.title')}</CardEyebrow>
      <p className="text-[15px] text-text">
        {t('migration.import.summary', {
          count: report.wouldCreate,
          here: report.alreadyHere,
        })}
      </p>
      <p className="text-sm text-text-muted">{t('migration.import.safe')}</p>

      {report.withPicture > 0 && (
        <Checkbox
          checked={connection.importImages && canPictures}
          disabled={!canPictures}
          onCheckedChange={(on) =>
            onConnection({ ...connection, importImages: on })
          }
          label={
            <span className="flex flex-col gap-1">
              {t('migration.import.pictures', { count: report.withPicture })}
              <span className="text-sm text-text-muted">
                {canPictures
                  ? t('migration.import.picturesHint')
                  : t('migration.import.noStorage')}
              </span>
            </span>
          }
        />
      )}

      {left > 0 && (
        <Checkbox
          checked={acknowledged}
          onCheckedChange={setAcknowledged}
          label={t('migration.import.leftOut', { count: left })}
        />
      )}

      <div>
        <Button
          loading={start.isPending}
          disabled={needsAcknowledgement}
          onClick={() =>
            start.mutate(
              { connection, checkId, acknowledgeSkipped: acknowledged },
              { onSuccess: (job) => onStarted(job.id) },
            )
          }
        >
          {t('migration.import.start')}
        </Button>
      </div>
      {start.isError && (
        <p role="alert" className="text-sm text-danger">
          {describeMigrationError(start.error, t)}
        </p>
      )}
    </Card>
  );
}

function ImportProgress({
  id,
  onBack,
  onAgain,
  again,
}: {
  id: string;
  onBack: () => void;
  onAgain: () => void;
  again: boolean;
}) {
  const { t } = useTranslation();
  const job = useMigrationImport(id);
  const cancel = useCancelMigrationImport();
  const data = job.data;

  if (job.isError) {
    return <QueryError error={job.error} onRetry={() => void job.refetch()} />;
  }
  if (!data) return <Spinner />;

  const running = data.status === 'RUNNING';
  return (
    <div className="flex flex-col gap-6">
      <Card className="flex max-w-3xl flex-col gap-4">
        <CardEyebrow>{t('migration.import.title')}</CardEyebrow>
        {running ? (
          <>
            <p className="text-[15px] text-text">
              {t('migration.import.running', {
                read: data.read,
                total: data.total,
              })}
            </p>
            <ProgressBar
              value={data.read}
              max={Math.max(data.total, data.read, 1)}
              label={t('migration.import.progress')}
            />
          </>
        ) : data.status === 'DONE' ? (
          <p className="text-[15px] font-medium text-text">
            {t('migration.import.done')}
          </p>
        ) : data.status === 'CANCELLED' ? (
          <p className="text-[15px] text-text">
            {t('migration.import.cancelled')}
          </p>
        ) : (
          <p role="alert" className="text-[15px] text-danger">
            {t(`migration.importFailures.${data.failure ?? 'unexpected'}`)}
          </p>
        )}

        <dl className="grid gap-4 sm:grid-cols-3">
          {(
            [
              ['created', data.created],
              ['alreadyHere', data.alreadyHere],
              ['failed', data.failed],
            ] as const
          ).map(([key, value]) => (
            <div
              key={key}
              className="flex flex-col gap-1 rounded-lg border border-line bg-white p-4"
            >
              <dt className="text-sm text-text-muted">
                {t(`migration.import.counts.${key}`)}
              </dt>
              <dd className="text-2xl font-semibold text-ink-soft">{value}</dd>
            </div>
          ))}
        </dl>

        {running && (
          <div>
            <Button
              variant="secondary"
              loading={cancel.isPending}
              onClick={() => cancel.mutate(id)}
            >
              {t('migration.import.stop')}
            </Button>
          </div>
        )}
        {cancel.isError && (
          <p role="alert" className="text-sm text-danger">
            {describeMigrationError(cancel.error, t)}
          </p>
        )}
        {!running && (
          <>
            <p className="text-sm text-text-muted">
              {t('migration.import.again')}
            </p>
            <div className="flex flex-wrap gap-3">
              <Button variant="secondary" onClick={onBack}>
                {t('migration.check.change')}
              </Button>
              <Button loading={again} onClick={onAgain}>
                {t('migration.check.again')}
              </Button>
            </div>
          </>
        )}
      </Card>

      {data.failures.length > 0 && (
        <Card className="flex max-w-3xl flex-col gap-3">
          <CardEyebrow>{t('migration.import.failures')}</CardEyebrow>
          <ul className="flex flex-col divide-y divide-line text-[15px]">
            {data.failures.map((failure) => (
              <li key={failure.checkId} className="flex gap-4 py-2">
                <span className="w-24 shrink-0 font-mono text-sm text-text-muted">
                  {failure.checkId}
                </span>
                <span className="[overflow-wrap:anywhere]">
                  {failure.message}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {data.warnings.length > 0 && (
        <Card className="flex max-w-3xl flex-col gap-3">
          <CardEyebrow>{t('migration.import.warnings')}</CardEyebrow>
          <p className="text-sm text-text-muted">
            {t('migration.import.warningsHint')}
          </p>
          <ul className="flex flex-col gap-1 text-[15px]">
            {data.warnings.map((warning) => (
              <li key={warning.name} className="flex justify-between gap-4">
                <span className="[overflow-wrap:anywhere]">{warning.name}</span>
                <span className="text-text-muted">{warning.count}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
