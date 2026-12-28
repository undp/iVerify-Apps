import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { Card } from '../../components/card';
import { FormField } from '../../components/form-field';
import { PasswordField } from '../../components/password-field';
import { Select } from '../../components/select';
import { TextField } from '../../components/text-field';
import {
  describeMigrationError,
  useMigrationSetup,
  useProbeMeedan,
  useStartMigrationCheck,
  type Connection,
} from './migration-api';

/** The workspace is a short name of letters, digits, dashes and underscores (the API checks it again). */
const WORKSPACE = /^[a-z0-9][a-z0-9_-]{0,99}$/i;

/**
 * Step 1: where to read from. The key is typed here, kept in the memory of this screen and sent to the API with each
 * request; it is not stored anywhere and is gone when the tab is hidden or the page is left.
 */
export function ConnectStep({
  connection,
  onChange,
  onStarted,
}: {
  connection: Connection;
  onChange: (connection: Connection) => void;
  /** The check was started: its ID */
  onStarted: (id: string) => void;
}) {
  const { t } = useTranslation();
  const setup = useMigrationSetup();
  const probe = useProbeMeedan();
  const start = useStartMigrationCheck();
  const [touched, setTouched] = useState(false);
  const set = (changes: Partial<Connection>) => {
    probe.reset();
    onChange({ ...connection, ...changes });
  };

  const problem = {
    workspace: !connection.workspace.trim()
      ? t('migration.connect.required')
      : !WORKSPACE.test(connection.workspace.trim())
        ? t('migration.connect.workspaceShape')
        : undefined,
    apiKey: !connection.apiKey.trim()
      ? t('migration.connect.required')
      : undefined,
    startDate: !connection.startDate
      ? t('migration.connect.required')
      : undefined,
    endDate:
      connection.endDate && connection.endDate < connection.startDate
        ? t('migration.connect.endBeforeStart')
        : undefined,
  };
  const valid = !Object.values(problem).some(Boolean);
  const shown = (field: keyof typeof problem) =>
    touched ? problem[field] : undefined;
  const checked = probe.data;

  return (
    <Card className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h3 className="text-base font-semibold text-ink-soft">
          {t('migration.connect.title')}
        </h3>
        <p className="text-sm text-text-muted">{t('migration.connect.hint')}</p>
      </div>

      <form
        className="grid gap-5 sm:grid-cols-2"
        autoComplete="off"
        onSubmit={(event) => {
          event.preventDefault();
          setTouched(true);
          if (valid) probe.mutate(connection);
        }}
      >
        <FormField
          label={t('migration.connect.workspace')}
          hint={t('migration.connect.workspaceHint')}
          error={shown('workspace')}
          required
        >
          {(control) => (
            <TextField
              {...control}
              value={connection.workspace}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => set({ workspace: event.target.value })}
            />
          )}
        </FormField>
        <FormField
          label={t('migration.connect.apiKey')}
          hint={t('migration.connect.apiKeyHint')}
          error={shown('apiKey')}
          required
        >
          {(control) => (
            <PasswordField
              {...control}
              value={connection.apiKey}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => set({ apiKey: event.target.value })}
            />
          )}
        </FormField>
        <FormField
          label={t('migration.connect.startDate')}
          hint={t('migration.connect.startDateHint')}
          error={shown('startDate')}
          required
        >
          {(control) => (
            <TextField
              {...control}
              type="date"
              value={connection.startDate}
              onChange={(event) => set({ startDate: event.target.value })}
            />
          )}
        </FormField>
        <FormField
          label={t('migration.connect.endDate')}
          hint={t('migration.connect.endDateHint')}
          error={shown('endDate')}
        >
          {(control) => (
            <TextField
              {...control}
              type="date"
              value={connection.endDate}
              onChange={(event) => set({ endDate: event.target.value })}
            />
          )}
        </FormField>
        <FormField
          label={t('migration.connect.language')}
          hint={t('migration.connect.languageHint')}
        >
          {(control) => (
            <Select
              {...control}
              value={connection.language}
              onValueChange={(language) => set({ language })}
              placeholder={t('migration.connect.languagePlaceholder')}
              options={(setup.data?.labelLanguages ?? []).map((code) => ({
                value: code,
                label: t(`migration.labelLanguages.${code}`, {
                  defaultValue: code,
                }),
              }))}
            />
          )}
        </FormField>
        <FormField
          label={t('migration.connect.resolvedStatus')}
          hint={t('migration.connect.resolvedStatusHint')}
        >
          {(control) => (
            <Select
              {...control}
              value={connection.resolvedStatus}
              onValueChange={(value) =>
                set({ resolvedStatus: value as Connection['resolvedStatus'] })
              }
              options={[
                {
                  value: 'final_approval',
                  label: t('stories.status.final_approval'),
                },
                {
                  value: 'ready_for_review',
                  label: t('stories.status.ready_for_review'),
                },
              ]}
            />
          )}
        </FormField>

        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Button
            type="submit"
            variant="secondary"
            loading={probe.isPending}
            disabled={touched && !valid}
          >
            {t('migration.connect.test')}
          </Button>
        </div>
      </form>

      {probe.isError && (
        <p role="alert" className="text-sm text-danger">
          {describeMigrationError(probe.error, t)}
        </p>
      )}

      {checked && (
        <div
          role="status"
          className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4"
        >
          <p className="flex items-start gap-2 text-[15px] text-text">
            <CheckCircle2
              aria-hidden="true"
              className="mt-0.5 size-5 shrink-0 text-status-published-dot"
            />
            <span>
              {t('migration.connect.connected', {
                team: checked.teamName,
                total: checked.itemsInWorkspace,
                matching: checked.matching,
              })}
            </span>
          </p>
          {checked.matching === 0 ? (
            <p className="text-sm text-text-muted">
              {t('migration.connect.noMatches')}
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-text-muted">
                {t('migration.connect.checkHint')}
              </p>
              <div>
                <Button
                  loading={start.isPending}
                  onClick={() =>
                    start.mutate(connection, {
                      onSuccess: (job) => onStarted(job.id),
                    })
                  }
                >
                  {t('migration.connect.runCheck')}
                </Button>
              </div>
              {start.isError && (
                <p role="alert" className="text-sm text-danger">
                  {describeMigrationError(start.error, t)}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
