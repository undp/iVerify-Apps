import { CreditCard, Pencil, Upload, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { describeError } from '../../api/errors';
import { Button } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { ColourField } from '../../components/colour-field';
import { isHexColour } from '../../lib/colour';
import { Dialog } from '../../components/dialog';
import { RowMenu } from '../../components/dropdown-menu';
import { FormField } from '../../components/form-field';
import { QueryError } from '../../components/query-error';
import { SortableList } from '../../components/sortable-list';
import { Skeleton } from '../../components/spinner';
import { Textarea, TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import { GraphqlError } from '../../graphql/transport';
import { useUnsavedClose } from '../../hooks/use-unsaved-close';
import { checkIcon, type IconProblem } from '../../lib/icon-file';
import { VerdictIcon } from '../../components/verdict-badge';
import {
  DialogTabs,
  LanguageChips,
  ListCard,
  SectionHeader,
  TranslationBlocks,
} from './config-parts';
import {
  useAdminVerdicts,
  useConfigActions,
  type VerdictItem,
} from './configurations-api';
import { needleAt } from '../../lib/verdict-needle';
import { removeVerdictIcon, uploadVerdictIcon } from './configurations-files';
import { useTranslationLanguages } from './translation-languages';

type Draft = {
  colour: string;
  name: string;
  description: string;
  /** What is written in each language but English; empty goes back to English's text */
  translations: Record<string, Record<string, string>>;
};

const draftOf = (verdict: VerdictItem | null): Draft => {
  const texts = Object.fromEntries(
    (verdict?.translations ?? []).map((item) => [item.languageCode, item]),
  );
  return {
    colour: verdict?.colour ?? '#EA8A3C',
    name: texts['en']?.name ?? '',
    description: texts['en']?.description ?? '',
    translations: Object.fromEntries(
      (verdict?.translations ?? [])
        .filter((item) => item.languageCode !== 'en')
        .map((item) => [
          item.languageCode,
          {
            name: item.nameInherited ? '' : item.name,
            description: item.descriptionInherited ? '' : item.description,
          },
        ]),
    ),
  };
};

function VerdictDialog({
  open,
  verdict,
  needle,
  onClose,
}: {
  open: boolean;
  verdict: VerdictItem | null;
  /** Where the needle of its gauge points, which is where it stands in the list (a new verdict goes last) */
  needle: number;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const languages = useTranslationLanguages();
  const { createVerdict, updateVerdict, refresh } = useConfigActions();
  const file = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState('details');
  const [draft, setDraft] = useState<Draft>(draftOf(null));
  const [errors, setErrors] = useState<{
    name?: boolean;
    colour?: boolean;
    description?: boolean;
    icon?: boolean;
  }>({});
  const [seen, setSeen] = useState<string | null>(null);
  // A new icon chosen but not saved yet, and a request to take the current one off
  const [icon, setIcon] = useState<File | null>(null);
  const [dropIcon, setDropIcon] = useState(false);
  // Why the file just chosen as the icon was refused, if it was
  const [iconError, setIconError] = useState<IconProblem | null>(null);
  // The API refused the name because another verdict has it
  const [taken, setTaken] = useState(false);
  const [saving, setSaving] = useState(false);
  const dirty =
    JSON.stringify(draft) !== JSON.stringify(draftOf(verdict)) ||
    icon !== null ||
    dropIcon;
  const unsaved = useUnsavedClose(dirty, onClose);

  const key = open ? (verdict?.id ?? 'new') : null;
  if (key !== seen) {
    setSeen(key);
    if (key) {
      setDraft(draftOf(verdict));
      setTab('details');
      setErrors({});
      setIcon(null);
      setDropIcon(false);
      setIconError(null);
      setTaken(false);
    }
  }
  // A local address for the icon chosen, given back when it changes or the box closes
  const preview = useMemo(
    () => (icon ? URL.createObjectURL(icon) : null),
    [icon],
  );
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  const save = async () => {
    const next = {
      name: !draft.name.trim(),
      colour: !isHexColour(draft.colour),
      description: !draft.description.trim(),
      // A verdict has an icon: the one chosen, or the one it has and was not taken off
      icon: !icon && (dropIcon || !verdict?.iconUrl),
    };
    setErrors(next);
    if (next.name || next.colour || next.description || next.icon) {
      setTab('details');
      return;
    }
    const translations = [
      {
        languageCode: 'en',
        name: draft.name.trim(),
        description: draft.description.trim(),
      },
      ...languages.map((language) => ({
        languageCode: language.code,
        name: draft.translations[language.code]?.name?.trim() || null,
        description:
          draft.translations[language.code]?.description?.trim() || null,
      })),
    ];
    setSaving(true);
    try {
      let id = verdict?.id;
      if (verdict) {
        await updateVerdict.mutateAsync({
          id: verdict.id,
          colour: draft.colour,
          translations,
        });
      } else {
        id = (
          await createVerdict.mutateAsync({
            colour: draft.colour,
            translations,
          })
        ).createVerdict.id;
      }
      if (id && icon) {
        await uploadVerdictIcon(id, icon);
        await refresh();
      } else if (id && dropIcon && verdict?.iconUrl) {
        await removeVerdictIcon(id);
        await refresh();
      }
      toast.success(t('config.verdicts.saved', { name: draft.name.trim() }));
      onClose();
    } catch (error) {
      if (error instanceof GraphqlError && error.code === 'CONFLICT') {
        setTaken(true);
        setTab('details');
      } else {
        toast.error(describeError(error, t));
      }
    } finally {
      setSaving(false);
    }
  };

  const shown = {
    name: draft.name,
    colour: draft.colour,
    iconUrl: dropIcon ? null : verdict?.iconUrl,
    needle,
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => !next && !saving && unsaved.request()}
        locked={saving}
        size="lg"
        title={t(
          verdict ? 'config.verdicts.editTitle' : 'config.verdicts.addTitle',
        )}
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
              {t('config.saveChanges')}
            </Button>
          </>
        }
      >
        <DialogTabs
          tab={tab}
          onTab={setTab}
          details={
            <div className="flex flex-col gap-6">
              <div className="flex gap-5">
                <div className="flex flex-col items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="flex size-24 items-center justify-center rounded-lg border border-dashed border-line-strong bg-surface text-slate-400"
                  >
                    {preview ? (
                      <img src={preview} alt="" className="size-14" />
                    ) : (
                      <VerdictIcon verdict={shown} className="size-14" />
                    )}
                  </span>
                  <span className="text-xs text-text-muted">
                    {t('config.verdicts.preview')}
                  </span>
                </div>
                <div className="flex flex-1 flex-col gap-5">
                  <div className="flex flex-col items-start gap-2">
                    <span className="text-sm font-semibold text-slate-700">
                      {t('config.verdicts.icon')}
                      <span aria-hidden="true" className="text-danger">
                        {' *'}
                      </span>
                      <span className="sr-only">{`(${t('common.required')})`}</span>
                    </span>
                    <input
                      ref={file}
                      type="file"
                      accept="image/svg+xml,image/png,image/jpeg,image/webp"
                      className="sr-only"
                      aria-label={t('config.verdicts.chooseIcon')}
                      onChange={(event) => {
                        const chosen = event.target.files?.[0] ?? null;
                        event.target.value = '';
                        if (!chosen) return;
                        // Looked at here, before anything is saved
                        void checkIcon(chosen).then((problem) => {
                          setIconError(problem);
                          if (!problem) {
                            setIcon(chosen);
                            setDropIcon(false);
                            setErrors((e) => ({ ...e, icon: false }));
                          }
                        });
                      }}
                    />
                    <div className="flex items-center gap-3">
                      <Button
                        variant="secondary"
                        size="sm"
                        className="gap-2"
                        onClick={() => file.current?.click()}
                      >
                        <Upload aria-hidden="true" className="size-3.5" />
                        {t('config.verdicts.upload')}
                      </Button>
                      {(icon || (verdict?.iconUrl && !dropIcon)) && (
                        <Button
                          variant="link"
                          className="text-sm text-danger"
                          onClick={() => {
                            setIcon(null);
                            setDropIcon(true);
                            setIconError(null);
                          }}
                        >
                          {t('config.verdicts.removeIcon')}
                        </Button>
                      )}
                    </div>
                    <p className="text-xs text-text-muted">
                      {t('config.verdicts.iconHint')}
                    </p>
                    {(iconError || errors.icon) && (
                      <p role="alert" className="text-xs text-danger">
                        {iconError
                          ? t(`config.verdicts.iconErrors.${iconError}`)
                          : t('config.verdicts.iconRequired')}
                      </p>
                    )}
                  </div>
                  <ColourField
                    label={t('config.verdicts.colour')}
                    hint={t('config.verdicts.colourHint')}
                    error={
                      errors.colour
                        ? t('config.verdicts.colourInvalid')
                        : undefined
                    }
                    paletteLabel={t('config.verdicts.palette')}
                    value={draft.colour}
                    required
                    onChange={(colour) => {
                      setDraft((d) => ({ ...d, colour }));
                      setErrors((e) => ({ ...e, colour: false }));
                    }}
                  />
                </div>
              </div>
              <FormField
                label={t('config.verdicts.name')}
                required
                error={
                  errors.name
                    ? t('config.verdicts.nameRequired')
                    : taken
                      ? t('config.verdicts.nameTaken')
                      : undefined
                }
              >
                {(control) => (
                  <TextField
                    {...control}
                    value={draft.name}
                    onChange={(event) => {
                      setDraft((d) => ({ ...d, name: event.target.value }));
                      setErrors((e) => ({ ...e, name: false }));
                      setTaken(false);
                    }}
                  />
                )}
              </FormField>
              <FormField
                label={t('config.verdicts.explanation')}
                hint={t('config.verdicts.explanationHint')}
                required
                error={
                  errors.description
                    ? t('config.verdicts.explanationRequired')
                    : undefined
                }
              >
                {(control) => (
                  <Textarea
                    {...control}
                    rows={3}
                    value={draft.description}
                    onChange={(event) => {
                      setDraft((d) => ({
                        ...d,
                        description: event.target.value,
                      }));
                      setErrors((e) => ({ ...e, description: false }));
                    }}
                  />
                )}
              </FormField>
            </div>
          }
          language={
            <TranslationBlocks
              intro={t('config.verdicts.translateIntro')}
              languages={languages}
              fields={[
                {
                  key: 'name',
                  label: (language) =>
                    t('config.verdicts.languageName', { language }),
                },
                {
                  key: 'description',
                  label: (language) =>
                    t('config.verdicts.languageExplanation', { language }),
                  multiline: true,
                },
              ]}
              values={draft.translations}
              onChange={(code, field, value) =>
                setDraft((d) => ({
                  ...d,
                  translations: {
                    ...d.translations,
                    [code]: { ...d.translations[code], [field]: value },
                  },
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

/** Configurations / Verdicts: the ratings fact-checkers give, each with its gauge, name and explanation. */
export function VerdictsTab() {
  const { t } = useTranslation();
  const toast = useToast();
  const verdicts = useAdminVerdicts();
  const languages = useTranslationLanguages();
  const { removeVerdict, reorderVerdicts } = useConfigActions();
  const [dialog, setDialog] = useState<{ verdict: VerdictItem | null } | null>(
    null,
  );
  const [removing, setRemoving] = useState<VerdictItem | null>(null);
  // The order just chosen, shown until the API has answered, so a row does not jump back and forth
  const [order, setOrder] = useState<string[] | null>(null);
  const items = order
    ? order.flatMap((id) => (verdicts.data ?? []).filter((v) => v.id === id))
    : (verdicts.data ?? []);

  return (
    <div className="flex flex-col gap-6">
      <SectionHeader
        title={t('config.verdicts.title')}
        hint={t('config.verdicts.hint')}
        addLabel={t('config.verdicts.add')}
        onAdd={() => setDialog({ verdict: null })}
      />
      {verdicts.isError && !verdicts.data ? (
        <QueryError
          error={verdicts.error}
          onRetry={() => void verdicts.refetch()}
        />
      ) : verdicts.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : (
        <SortableList
          label={t('config.verdicts.title')}
          items={items}
          onReorder={(ids) => {
            setOrder(ids);
            reorderVerdicts.mutate(ids, { onSettled: () => setOrder(null) });
          }}
        >
          {(verdict, handle) => (
            <ListCard className="flex items-start gap-4">
              <span className="pt-4">{handle}</span>
              <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-surface">
                <VerdictIcon
                  verdict={{
                    ...verdict,
                    needle: needleAt(
                      items.findIndex((item) => item.id === verdict.id),
                      items.length,
                    ),
                  }}
                  className="size-8"
                />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <b className="text-[15px] font-semibold text-text">
                  {verdict.name}
                </b>
                <p className="text-[13px] text-text-muted">
                  {verdict.description}
                </p>
                <LanguageChips
                  translations={Object.fromEntries(
                    languages.map((language) => [
                      language.code,
                      !verdict.translations.find(
                        (item) => item.languageCode === language.code,
                      )?.nameInherited,
                    ]),
                  )}
                />
              </div>
              <RowMenu
                name={verdict.name}
                items={[
                  {
                    label: t('config.edit'),
                    icon: <Pencil />,
                    onSelect: () => setDialog({ verdict }),
                  },
                  {
                    label: t('config.remove'),
                    icon: <X />,
                    danger: true,
                    onSelect: () => setRemoving(verdict),
                  },
                ]}
              />
            </ListCard>
          )}
        </SortableList>
      )}
      <VerdictDialog
        open={!!dialog}
        verdict={dialog?.verdict ?? null}
        needle={
          dialog?.verdict
            ? needleAt(
                items.findIndex((item) => item.id === dialog.verdict?.id),
                items.length,
              )
            : // A new verdict goes at the end of the list
              needleAt(items.length, items.length + 1)
        }
        onClose={() => setDialog(null)}
      />
      <ConfirmDialog
        open={!!removing}
        title={t('config.verdicts.removeTitle')}
        confirmLabel={t('config.remove')}
        busy={removeVerdict.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          if (!removing) return;
          removeVerdict.mutate(removing.id, {
            onSuccess: () =>
              toast.success(
                t('config.verdicts.removed', { name: removing.name }),
              ),
            onSettled: () => setRemoving(null),
          });
        }}
      >
        {t('config.verdicts.removeBody')}
      </ConfirmDialog>
    </div>
  );
}
