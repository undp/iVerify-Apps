import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { describeError } from '../../api/errors';
import { Button } from '../../components/button';
import { Dialog } from '../../components/dialog';
import { Select } from '../../components/select';
import { useToast } from '../../components/toast-context';
import type { Connection } from './migration-api';
import {
  choiceOf,
  choiceValue,
  mappedTo,
  useFix,
  type Choice,
  type Kind,
} from './use-fix';

interface Missing {
  kind: Kind;
  name: string;
}

/**
 * What to do about one name Meedan has and this back office does not: a choice, and the button that does it. Adding asks
 * first, naming what is added; using one that is here is only remembered for the next check.
 */
export function FixAction({
  kind,
  name,
  connection,
  onConnection,
  onChanged,
}: {
  kind: Kind;
  name: string;
  connection: Connection;
  onConnection: (connection: Connection) => void;
  /** Something was added or mapped: the check is out of date */
  onChanged: (kind: Kind, name: string) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const fix = useFix(connection, onConnection);
  const [choice, setChoice] = useState<Choice | undefined>();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  const seen = new Set<string>();
  const options = [
    ...(fix.mayAdd
      ? [
          {
            value: 'add',
            label: t(`migration.fix.addNew.${kind}`),
          },
        ]
      : []),
    ...fix.existing(kind).flatMap((target) => {
      if (seen.has(target)) return [];
      seen.add(target);
      return [
        {
          value: `use:${target}`,
          label: t('migration.fix.use', { name: target }),
        },
      ];
    }),
  ];

  const apply = async () => {
    if (!choice) return;
    if (choice.kind === 'use') {
      fix.useExisting(kind, name, choice.name);
      toast.info(t('migration.fix.mapped', { name, target: choice.name }));
      onChanged(kind, name);
      return;
    }
    setAsking(true);
  };

  const confirm = async () => {
    setBusy(true);
    try {
      await fix.addNew(kind, name);
      toast.success(t('migration.fix.added', { name }));
      setAsking(false);
      setChoice(undefined);
      onChanged(kind, name);
    } catch (error) {
      toast.error(describeError(error, t));
    } finally {
      setBusy(false);
    }
  };

  const mapped = mappedTo(connection, kind, name);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {mapped ? (
        <span className="text-sm text-text-muted">
          {t('migration.fix.mappedTo', { target: mapped })}
        </span>
      ) : (
        <>
          <Select
            aria-label={t('migration.fix.choose', { name })}
            className="min-w-52 max-w-72"
            value={choiceValue(choice)}
            onValueChange={(value) => setChoice(choiceOf(value))}
            placeholder={t('migration.fix.placeholder')}
            options={options}
          />
          <Button
            size="sm"
            variant="secondary"
            disabled={!choice}
            onClick={() => void apply()}
          >
            {t('migration.fix.apply')}
          </Button>
        </>
      )}
      <Dialog
        open={asking}
        onOpenChange={(next) => !next && !busy && setAsking(false)}
        locked={busy}
        title={t(`migration.fix.askTitle.${kind}`)}
        icon={<Plus />}
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => setAsking(false)}
            >
              {t('common.cancel')}
            </Button>
            <Button size="sm" loading={busy} onClick={() => void confirm()}>
              {t('migration.fix.add')}
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-text">
          {t(`migration.fix.ask.${kind}`, { name })}
        </p>
      </Dialog>
    </div>
  );
}

/**
 * "Add everything that is missing as new", for a person who trusts the names: it lists them and asks once. It never adds
 * anything before that, and a name that fails is told, with the others still added.
 */
export function AddAll({
  missing,
  connection,
  onConnection,
  onChanged,
}: {
  missing: Missing[];
  connection: Connection;
  onConnection: (connection: Connection) => void;
  onChanged: (kind: Kind, name: string) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const fix = useFix(connection, onConnection);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!fix.mayAdd || !missing.length) return null;

  const run = async () => {
    setBusy(true);
    let added = 0;
    for (const { kind, name } of missing) {
      try {
        await fix.addNew(kind, name);
        added += 1;
        onChanged(kind, name);
      } catch (error) {
        toast.error(`${name}: ${describeError(error, t)}`);
      }
    }
    setBusy(false);
    setAsking(false);
    if (added) {
      toast.success(t('migration.fix.addedMany', { count: added }));
    }
  };

  return (
    <>
      <Button variant="secondary" onClick={() => setAsking(true)}>
        {t('migration.fix.addAll', { count: missing.length })}
      </Button>
      <Dialog
        open={asking}
        onOpenChange={(next) => !next && !busy && setAsking(false)}
        locked={busy}
        title={t('migration.fix.addAllTitle', { count: missing.length })}
        icon={<Plus />}
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => setAsking(false)}
            >
              {t('common.cancel')}
            </Button>
            <Button size="sm" loading={busy} onClick={() => void run()}>
              {t('migration.fix.add')}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 text-sm leading-6 text-text">
          <p>{t('migration.fix.addAllBody')}</p>
          <ul className="max-h-60 list-disc overflow-y-auto pl-5">
            {missing.map(({ kind, name }) => (
              <li key={`${kind}:${name}`}>
                {fix.label(kind)}: {name}
              </li>
            ))}
          </ul>
        </div>
      </Dialog>
    </>
  );
}
