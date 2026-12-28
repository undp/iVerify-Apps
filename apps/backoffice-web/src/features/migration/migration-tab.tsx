import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/auth-context';
import { Button } from '../../components/button';
import { cx } from '../../components/cx';
import { CheckStep } from './check-step';
import { ConnectStep } from './connect-step';
import { useStartMigrationCheck, type Connection } from './migration-api';
import { useMigrationUnlock } from './unlock';

const EMPTY: Connection = {
  workspace: '',
  apiKey: '',
  startDate: '',
  endDate: '',
  language: 'en',
  resolvedStatus: 'final_approval',
  verdictAliases: {},
  categoryAliases: {},
  importImages: false,
};

/**
 * Settings / Configurations / Migration: moves the stories of a Meedan Check workspace into the back office, in steps.
 * Step 1 connects, step 2 checks what is missing here without writing anything; the import itself is the next stage.
 * What is typed, the key included, lives in this component only: hiding the tab or leaving the page drops it.
 */
export function MigrationTab() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { lock } = useMigrationUnlock(user?.id);
  const [connection, setConnection] = useState<Connection>(EMPTY);
  const [checkId, setCheckId] = useState<string | null>(null);
  const [importId, setImportId] = useState<string | null>(null);
  const again = useStartMigrationCheck();

  const steps = [
    t('migration.steps.connect'),
    t('migration.steps.check'),
    t('migration.steps.import'),
  ];
  const current = importId ? 2 : checkId ? 1 : 0;

  return (
    <section className="flex flex-col gap-6" aria-labelledby="migration-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2
            id="migration-title"
            className="text-lg font-semibold text-ink-soft"
          >
            {t('migration.title')}
          </h2>
          <p className="max-w-3xl text-sm text-text-muted">
            {t('migration.intro')}
          </p>
        </div>
        <Button variant="link" className="text-sm" onClick={lock}>
          {t('migration.hide')}
        </Button>
      </div>

      <ol
        aria-label={t('common.steps')}
        className="flex flex-wrap gap-x-6 gap-y-2 border-b border-line text-sm"
      >
        {steps.map((label, index) => (
          <li
            key={label}
            aria-current={index === current ? 'step' : undefined}
            className={cx(
              '-mb-px border-b-2 pb-3',
              index === current
                ? 'border-primary font-semibold text-primary'
                : 'border-transparent text-text-muted',
            )}
          >
            {index + 1}. {label}
          </li>
        ))}
      </ol>

      {checkId ? (
        <>
          <CheckStep
            key={checkId}
            id={checkId}
            connection={connection}
            onConnection={setConnection}
            importId={importId}
            onImportStarted={setImportId}
            onBack={() => {
              setCheckId(null);
              setImportId(null);
            }}
            again={again.isPending}
            onAgain={() =>
              again.mutate(connection, {
                onSuccess: (job) => {
                  setCheckId(job.id);
                  setImportId(null);
                },
              })
            }
          />
          {again.isError && (
            <p role="alert" className="text-sm text-danger">
              {t('migration.check.againFailed')}
            </p>
          )}
        </>
      ) : (
        <ConnectStep
          connection={connection}
          onChange={setConnection}
          onStarted={setCheckId}
        />
      )}
    </section>
  );
}
