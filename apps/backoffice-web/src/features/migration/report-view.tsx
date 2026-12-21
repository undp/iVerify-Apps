import { AlertTriangle, CircleCheck, Info, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../components/badge';
import { Card, CardEyebrow } from '../../components/card';
import { AddAll, FixAction } from './fix-actions';
import { mappedTo } from './use-fix';
import type { Connection, MigrationReport, Severity } from './migration-api';
import type { Kind } from './use-fix';

/** What the fix step needs: the connection (it holds the aliases) and what to tell the screen when something changed. */
export interface Fix {
  connection: Connection;
  onConnection: (connection: Connection) => void;
  onChanged: (kind: Kind, name: string) => void;
  /** Names (as `kind:name`) added or mapped since this check: the report still lists them as missing */
  handled: ReadonlySet<string>;
}

const SEVERITY_ORDER: Severity[] = ['MUST', 'SHOULD', 'INFO'];

const ICON: Record<Severity, ReactNode> = {
  MUST: <XCircle aria-hidden="true" className="size-5 text-danger" />,
  SHOULD: (
    <AlertTriangle
      aria-hidden="true"
      className="size-5 text-status-pending-dot"
    />
  ),
  INFO: <Info aria-hidden="true" className="size-5 text-text-subtle" />,
};

/** The numbers at the top: what would be added, what is here already, what cannot be imported. */
function Totals({ report }: { report: MigrationReport }) {
  const { t } = useTranslation();
  const cells = [
    ['wouldCreate', report.wouldCreate],
    ['alreadyHere', report.alreadyHere],
    ['cannotImport', report.cannotImport],
  ] as const;
  return (
    <dl className="grid gap-4 sm:grid-cols-3">
      {cells.map(([key, value]) => (
        <div
          key={key}
          className="flex flex-col gap-1 rounded-lg border border-line bg-white p-4"
        >
          <dt className="text-sm text-text-muted">
            {t(`migration.report.totals.${key}`)}
          </dt>
          <dd className="text-2xl font-semibold text-ink-soft">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Each finding in words: what is wrong or worth knowing, and what to do, most urgent first. */
function Findings({ report }: { report: MigrationReport }) {
  const { t } = useTranslation();
  const sorted = [...report.findings].sort(
    (a, b) =>
      SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity),
  );
  return (
    <Card className="flex flex-col gap-4">
      <CardEyebrow>{t('migration.report.findings')}</CardEyebrow>
      {report.ready ? (
        <p className="flex items-center gap-2 text-[15px] text-text">
          <CircleCheck
            aria-hidden="true"
            className="size-5 text-status-published-dot"
          />
          {t('migration.report.ready')}
        </p>
      ) : (
        <p className="text-[15px] text-text">
          {t('migration.report.notReady')}
        </p>
      )}
      <ul className="flex flex-col divide-y divide-line">
        {sorted.map((finding) => {
          const [server = '', meedan = ''] = (finding.detail ?? '').split('|');
          return (
            <li key={finding.code} className="flex gap-3 py-3 first:pt-0">
              <span className="mt-0.5 shrink-0">{ICON[finding.severity]}</span>
              <div className="flex min-w-0 flex-col gap-1">
                <p className="flex flex-wrap items-center gap-2 text-[15px] font-medium text-text">
                  <span>
                    {t(`migration.findings.${finding.code}.title`, {
                      count: finding.count,
                    })}
                  </span>
                  <Badge
                    tone={
                      finding.severity === 'MUST'
                        ? 'danger'
                        : finding.severity === 'SHOULD'
                          ? 'pending'
                          : 'progress'
                    }
                    dot={false}
                  >
                    {t(`migration.report.severity.${finding.severity}`)}
                  </Badge>
                </p>
                <p className="text-sm text-text-muted">
                  {t(`migration.findings.${finding.code}.hint`, {
                    count: finding.count,
                    server,
                    meedan,
                  })}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Names Meedan uses (verdicts or categories) and whether each is here already. */
function Names({
  title,
  hint,
  rows,
  kind,
  fix,
}: {
  title: string;
  hint: string;
  rows: MigrationReport['verdicts'];
  kind: Kind;
  fix?: Fix;
}) {
  const { t } = useTranslation();
  if (!rows.length) return null;
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <CardEyebrow>{title}</CardEyebrow>
        <p className="text-sm text-text-muted">{hint}</p>
      </div>
      <table className="w-full text-left text-[15px]">
        <thead className="text-sm text-text-muted">
          <tr>
            <th scope="col" className="py-2 font-normal">
              {t('migration.report.name')}
            </th>
            <th scope="col" className="py-2 text-right font-normal">
              {t('migration.report.stories')}
            </th>
            <th scope="col" className="py-2 pl-4 font-normal">
              {t('migration.report.here')}
            </th>
            {fix && (
              <th scope="col" className="py-2 pl-4 font-normal">
                {t('migration.fix.whatToDo')}
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name} className="border-t border-line">
              <td className="py-2 [overflow-wrap:anywhere]">{row.name}</td>
              <td className="py-2 text-right">{row.stories}</td>
              <td className="py-2 pl-4">
                <Badge tone={row.found ? 'published' : 'danger'}>
                  {row.found
                    ? t('migration.report.found')
                    : t('migration.report.missing')}
                </Badge>
              </td>
              {fix && (
                <td className="py-2 pl-4">
                  {!row.found && fix.handled.has(`${kind}:${row.name}`) && (
                    <span className="text-sm text-text-muted">
                      {mappedTo(fix.connection, kind, row.name)
                        ? t('migration.fix.mappedTo', {
                            target: mappedTo(fix.connection, kind, row.name),
                          })
                        : t('migration.fix.addedDone')}
                    </span>
                  )}
                  {!row.found && !fix.handled.has(`${kind}:${row.name}`) && (
                    <FixAction
                      kind={kind}
                      name={row.name}
                      connection={fix.connection}
                      onConnection={fix.onConnection}
                      onChanged={fix.onChanged}
                    />
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function Counts({
  title,
  rows,
  translate,
}: {
  title: string;
  rows: { name: string; count: number }[];
  translate?: (name: string) => string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <h4 className="text-sm font-semibold text-text-muted">{title}</h4>
      <ul className="flex flex-col gap-1 text-[15px]">
        {rows.map((row) => (
          <li key={row.name} className="flex justify-between gap-4">
            <span className="[overflow-wrap:anywhere]">
              {translate ? translate(row.name) : row.name}
            </span>
            <span className="text-text-muted">{row.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What the check found, in the order a person needs it: the totals, what to do, the names, and the detail. */
export function ReportView({
  report,
  fix,
}: {
  report: MigrationReport;
  fix?: Fix;
}) {
  const { t } = useTranslation();
  // What "Add all" would add: not the names already added or mapped (this round or in an earlier one)
  const open = (kind: Kind, name: string) =>
    !fix?.handled.has(`${kind}:${name}`) &&
    !(fix && mappedTo(fix.connection, kind, name));
  const missing = [
    ...report.verdicts
      .filter((row) => !row.found && open('verdict', row.name))
      .map((row) => ({ kind: 'verdict' as const, name: row.name })),
    ...report.categories
      .filter((row) => !row.found && open('category', row.name))
      .map((row) => ({ kind: 'category' as const, name: row.name })),
  ];
  return (
    <div className="flex flex-col gap-6">
      <p className="text-[15px] text-text">
        {t('migration.report.summary', {
          team: report.teamName,
          read: report.read,
          matching: report.matching,
        })}
      </p>
      <Totals report={report} />
      <Findings report={report} />
      {fix && missing.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <AddAll
            missing={missing}
            connection={fix.connection}
            onConnection={fix.onConnection}
            onChanged={fix.onChanged}
          />
          <p className="text-sm text-text-muted">{t('migration.fix.hint')}</p>
        </div>
      )}
      <Names
        title={t('migration.report.verdicts')}
        hint={t('migration.report.verdictsHint')}
        rows={report.verdicts}
        kind="verdict"
        fix={fix}
      />
      <Names
        title={t('migration.report.categories')}
        hint={t('migration.report.categoriesHint')}
        rows={report.categories}
        kind="category"
        fix={fix}
      />
      {report.problems.length > 0 && (
        <Card className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <CardEyebrow>{t('migration.report.problems')}</CardEyebrow>
            <p className="text-sm text-text-muted">
              {t('migration.report.problemsHint')}
            </p>
          </div>
          <ul className="flex flex-col divide-y divide-line text-[15px]">
            {report.problems.map((problem) => (
              <li key={problem.checkId} className="flex gap-4 py-2">
                <span className="w-24 shrink-0 font-mono text-sm text-text-muted">
                  {problem.checkId}
                </span>
                <span className="[overflow-wrap:anywhere]">
                  {problem.message}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card className="grid gap-6 sm:grid-cols-3">
        <Counts
          title={t('migration.report.byImportedStatus')}
          rows={report.byImportedStatus}
          translate={(name) =>
            t(`stories.status.${name}`, { defaultValue: name })
          }
        />
        <Counts
          title={t('migration.report.byMeedanStatus')}
          rows={report.byMeedanStatus}
        />
        <Counts
          title={t('migration.report.byReportState')}
          rows={report.byReportState}
          translate={(name) =>
            t(`migration.report.reportStates.${name}`, { defaultValue: name })
          }
        />
      </Card>
    </div>
  );
}
