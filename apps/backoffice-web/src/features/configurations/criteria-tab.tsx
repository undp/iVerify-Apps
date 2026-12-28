import { CreditCard, Pencil, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { describeError } from '../../api/errors';
import { Badge } from '../../components/badge';
import { Button } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { Dialog } from '../../components/dialog';
import { RowMenu } from '../../components/dropdown-menu';
import { FormField } from '../../components/form-field';
import { QueryError } from '../../components/query-error';
import { SortableList } from '../../components/sortable-list';
import { Skeleton } from '../../components/spinner';
import { Select } from '../../components/select';
import { Switch } from '../../components/switch';
import { Textarea } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import { GraphqlError } from '../../graphql/transport';
import { useUnsavedClose } from '../../hooks/use-unsaved-close';
import { STORY_FLAG_NAMES, type StoryFlagName } from '../../lib/story-flags';
import {
  DialogTabs,
  LanguageChips,
  ListCard,
  SectionHeader,
  TranslationBlocks,
} from './config-parts';
import {
  useAdminCriteria,
  useConfigActions,
  type CriterionItem,
} from './configurations-api';
import { useTranslationLanguages } from './translation-languages';

export type CriteriaKind = 'intake' | 'review' | 'final';

const apiKind = (kind: CriteriaKind) =>
  kind === 'intake'
    ? ('INTAKE' as const)
    : kind === 'final'
      ? ('FINAL' as const)
      : ('REVIEW' as const);

function CriterionDialog({
  kind,
  open,
  criterion,
  onClose,
}: {
  kind: CriteriaKind;
  open: boolean;
  criterion: CriterionItem | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const languages = useTranslationLanguages();
  const { createCriterion, updateCriterion } = useConfigActions();
  const [tab, setTab] = useState('details');
  const [text, setText] = useState('');
  const [translations, setTranslations] = useState<
    Record<string, Record<string, string>>
  >({});
  const [error, setError] = useState(false);
  // The API refused the text because the checklist already has it
  const [taken, setTaken] = useState(false);
  // Intake items only: whether the item has to be ticked, and the flag a ticked optional one gives the story
  const [required, setRequired] = useState(true);
  const [flag, setFlag] = useState<StoryFlagName | ''>('');
  const [seen, setSeen] = useState<string | null>(null);
  const withOptions = kind === 'intake';
  const saving = createCriterion.isPending || updateCriterion.isPending;
  const savedTexts = (criterion?.translations ?? []).filter(
    (item) => item.languageCode !== 'en',
  );
  const dirty =
    (withOptions &&
      (required !== (criterion?.required ?? true) ||
        flag !== (criterion?.flag ?? ''))) ||
    text !==
      (criterion?.translations.find((item) => item.languageCode === 'en')
        ?.text ?? '') ||
    JSON.stringify(
      Object.fromEntries(
        Object.entries(translations).filter(([, value]) => value.text),
      ),
    ) !==
      JSON.stringify(
        Object.fromEntries(
          savedTexts
            .filter((item) => !item.inherited && item.text)
            .map((item) => [item.languageCode, { text: item.text }]),
        ),
      );
  const unsaved = useUnsavedClose(dirty, onClose);

  const key = open ? (criterion?.id ?? 'new') : null;
  if (key !== seen) {
    setSeen(key);
    if (key) {
      const own = criterion?.translations ?? [];
      setText(own.find((item) => item.languageCode === 'en')?.text ?? '');
      setTranslations(
        Object.fromEntries(
          own
            .filter((item) => item.languageCode !== 'en')
            .map((item) => [
              item.languageCode,
              { text: item.inherited ? '' : item.text },
            ]),
        ),
      );
      setRequired(criterion?.required ?? true);
      setFlag(criterion?.flag ?? '');
      setTab('details');
      setError(false);
      setTaken(false);
    }
  }

  const save = async () => {
    if (!text.trim()) {
      setError(true);
      setTab('details');
      return;
    }
    const all = [
      { languageCode: 'en', text: text.trim() },
      ...languages.map((language) => ({
        languageCode: language.code,
        text: translations[language.code]?.text?.trim() || null,
      })),
    ];
    // A required item gives no flag, whatever was chosen before it was made required
    const options = withOptions
      ? { required, flag: required ? null : flag || null }
      : {};
    try {
      if (criterion) {
        await updateCriterion.mutateAsync({
          id: criterion.id,
          translations: all,
          ...options,
        });
      } else {
        await createCriterion.mutateAsync({
          kind: apiKind(kind),
          translations: all,
          ...options,
        });
      }
      toast.success(t(`config.${kind}.saved`));
      onClose();
    } catch (failure) {
      if (failure instanceof GraphqlError && failure.code === 'CONFLICT') {
        setTaken(true);
        setTab('details');
        return;
      }
      toast.error(describeError(failure, t));
    }
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => !next && !saving && unsaved.request()}
        locked={saving}
        title={t(`config.${kind}.${criterion ? 'editTitle' : 'addTitle'}`)}
        icon={<CreditCard />}
        footer={
          <>
            <Button
              variant="secondary"
              disabled={saving}
              onClick={unsaved.request}
            >
              {t('common.cancel')}
            </Button>
            <Button loading={saving} onClick={() => void save()}>
              {t('common.save')}
            </Button>
          </>
        }
      >
        <DialogTabs
          tab={tab}
          onTab={setTab}
          details={
            <div className="flex flex-col gap-5">
              <FormField
                label={t('config.criteria.text')}
                required
                error={
                  error
                    ? t('config.criteria.textRequired')
                    : taken
                      ? t('config.criteria.textTaken')
                      : undefined
                }
              >
                {(control) => (
                  <Textarea
                    {...control}
                    rows={3}
                    value={text}
                    onChange={(event) => {
                      setText(event.target.value);
                      setError(false);
                      setTaken(false);
                    }}
                  />
                )}
              </FormField>
              {withOptions && (
                <>
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex flex-col gap-0.5">
                      <span
                        id="criterion-required"
                        className="text-sm font-medium text-text"
                      >
                        {t('config.criteria.required')}
                      </span>
                      <span
                        id="criterion-required-hint"
                        className="text-[13px] text-text-muted"
                      >
                        {t('config.criteria.requiredHint')}
                      </span>
                    </div>
                    <Switch
                      checked={required}
                      onCheckedChange={(next) => {
                        setRequired(next);
                        if (next) setFlag('');
                      }}
                      aria-labelledby="criterion-required"
                      aria-describedby="criterion-required-hint"
                    />
                  </div>
                  <FormField
                    label={t('config.criteria.flag')}
                    hint={t(
                      required
                        ? 'config.criteria.flagNeedsOptional'
                        : 'config.criteria.flagHint',
                    )}
                  >
                    {(control) => (
                      <Select
                        {...control}
                        value={flag}
                        disabled={required}
                        onValueChange={(next) =>
                          setFlag(next as StoryFlagName | '')
                        }
                        emptyLabel={t('config.criteria.flagNone')}
                        options={STORY_FLAG_NAMES.map((name) => ({
                          value: name,
                          label: t(`stories.flags.${name}`),
                        }))}
                      />
                    )}
                  </FormField>
                </>
              )}
            </div>
          }
          language={
            <TranslationBlocks
              intro={t(`config.${kind}.translateIntro`)}
              languages={languages}
              fields={[
                {
                  key: 'text',
                  label: (language) =>
                    t('config.criteria.languageText', { language }),
                },
              ]}
              values={translations}
              onChange={(code, field, value) =>
                setTranslations((all) => ({
                  ...all,
                  [code]: { ...all[code], [field]: value },
                }))
              }
            />
          }
        />
      </Dialog>
      {unsaved.dialog}
    </>
  );
}

/**
 * Configurations / Intake criteria and Editorial review criteria: the checklists, in the order they are shown.
 * Drag a row by its handle (or focus the handle and use the arrow keys) to move it.
 */
export function CriteriaTab({ kind }: { kind: CriteriaKind }) {
  const { t } = useTranslation();
  const toast = useToast();
  const criteria = useAdminCriteria(apiKind(kind));
  const languages = useTranslationLanguages();
  const { removeCriterion, reorderCriteria } = useConfigActions();
  const [dialog, setDialog] = useState<{
    criterion: CriterionItem | null;
  } | null>(null);
  const [removing, setRemoving] = useState<CriterionItem | null>(null);
  // The order just chosen, shown until the API has answered, so a row does not jump back and forth
  const [order, setOrder] = useState<string[] | null>(null);

  const items = order
    ? order.flatMap((id) => (criteria.data ?? []).filter((c) => c.id === id))
    : (criteria.data ?? []);

  return (
    <div className="flex flex-col gap-6">
      <SectionHeader
        title={t(`config.${kind}.title`)}
        hint={t(`config.${kind}.hint`)}
        addLabel={t(`config.${kind}.add`)}
        onAdd={() => setDialog({ criterion: null })}
      />
      {criteria.isError && !criteria.data ? (
        <QueryError
          error={criteria.error}
          onRetry={() => void criteria.refetch()}
        />
      ) : criteria.isPending ? (
        <Skeleton className="h-14 w-full" />
      ) : (
        <SortableList
          label={t(`config.${kind}.title`)}
          items={items}
          onReorder={(ids) => {
            setOrder(ids);
            reorderCriteria.mutate(
              { kind: apiKind(kind), ids },
              { onSettled: () => setOrder(null) },
            );
          }}
        >
          {(item, handle, index) => (
            <ListCard className="flex items-center gap-4 !py-4">
              {handle}
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[13px] text-text-muted">
                {index + 1}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <span className="text-[13px] text-text">{item.text}</span>
                {kind === 'intake' && !item.required && (
                  <span className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
                    <Badge tone="pending" dot={false}>
                      {t('config.criteria.optional')}
                    </Badge>
                    {item.flag && (
                      <span>
                        {t('config.criteria.addsFlag', {
                          flag: t(`stories.flags.${item.flag}`),
                        })}
                      </span>
                    )}
                  </span>
                )}
                <LanguageChips
                  translations={Object.fromEntries(
                    languages.map((language) => [
                      language.code,
                      !item.translations.find(
                        (own) => own.languageCode === language.code,
                      )?.inherited,
                    ]),
                  )}
                />
              </div>
              <RowMenu
                name={item.text}
                items={[
                  {
                    label: t('config.edit'),
                    icon: <Pencil />,
                    onSelect: () => setDialog({ criterion: item }),
                  },
                  {
                    label: t('config.remove'),
                    icon: <X />,
                    danger: true,
                    onSelect: () => setRemoving(item),
                  },
                ]}
              />
            </ListCard>
          )}
        </SortableList>
      )}
      <CriterionDialog
        kind={kind}
        open={!!dialog}
        criterion={dialog?.criterion ?? null}
        onClose={() => setDialog(null)}
      />
      <ConfirmDialog
        open={!!removing}
        title={t(`config.${kind}.removeTitle`)}
        confirmLabel={t('config.remove')}
        busy={removeCriterion.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          if (!removing) return;
          removeCriterion.mutate(removing.id, {
            onSuccess: () => toast.success(t(`config.${kind}.removed`)),
            onSettled: () => setRemoving(null),
          });
        }}
      >
        {t('config.criteria.removeBody')}
      </ConfirmDialog>
    </div>
  );
}
