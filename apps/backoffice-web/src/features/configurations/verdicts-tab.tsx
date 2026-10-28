import { CreditCard, Pencil, Upload, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { describeError } from '../../api/errors';
import { Button } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { cx } from '../../components/cx';
import { Dialog } from '../../components/dialog';
import { RowMenu } from '../../components/dropdown-menu';
import { FormField } from '../../components/form-field';
import { QueryError } from '../../components/query-error';
import { SortableList } from '../../components/sortable-list';
import { Skeleton } from '../../components/spinner';
import { Textarea, TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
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

const PALETTE = [
  '#10B981',
  '#84CC16',
  '#EAB308',
  '#EA8A3C',
  '#EF4444',
  '#615D67',
  '#0385CA',
  '#8B5CF6',
  '#EC4899',
  '#14B8A6',
  '#06B6D4',
  '#92400E',
];
const HEX = /^#[0-9a-f]{6}$/i;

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
  const [errors, setErrors] = useState<{ name?: boolean; colour?: boolean }>(
    {},
  );
  const [seen, setSeen] = useState<string | null>(null);
  // A new icon chosen but not saved yet, and a request to take the current one off
  const [icon, setIcon] = useState<File | null>(null);
  const [dropIcon, setDropIcon] = useState(false);
  const [saving, setSaving] = useState(false);

  const key = open ? (verdict?.id ?? 'new') : null;
  if (key !== seen) {
    setSeen(key);
    if (key) {
      setDraft(draftOf(verdict));
      setTab('details');
      setErrors({});
      setIcon(null);
      setDropIcon(false);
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
    const next = { name: !draft.name.trim(), colour: !HEX.test(draft.colour) };
    setErrors(next);
    if (next.name || next.colour) {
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
      toast.error(describeError(error, t));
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
    <Dialog
      open={open}
      onOpenChange={(next) => !next && !saving && onClose()}
      locked={saving}
      size="lg"
      title={t(
        verdict ? 'config.verdicts.editTitle' : 'config.verdicts.addTitle',
      )}
      icon={<CreditCard />}
      footer={
        <>
          <Button variant="secondary" disabled={saving} onClick={onClose}>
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
                      if (chosen) {
                        setIcon(chosen);
                        setDropIcon(false);
                      }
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
                        }}
                      >
                        {t('config.verdicts.removeIcon')}
                      </Button>
                    )}
                  </div>
                  <p className="text-xs text-text-muted">
                    {t('config.verdicts.iconHint')}
                  </p>
                </div>
                <FormField
                  label={t('config.verdicts.colour')}
                  hint={t('config.verdicts.colourHint')}
                  error={
                    errors.colour
                      ? t('config.verdicts.colourInvalid')
                      : undefined
                  }
                >
                  {(control) => (
                    <div className="flex flex-col gap-3">
                      <div className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="size-10 shrink-0 rounded-md border border-line"
                          style={{
                            backgroundColor: HEX.test(draft.colour)
                              ? draft.colour
                              : 'transparent',
                          }}
                        />
                        <TextField
                          {...control}
                          className="w-36 font-mono"
                          maxLength={7}
                          value={draft.colour}
                          onChange={(event) =>
                            setDraft((d) => ({
                              ...d,
                              colour: event.target.value,
                            }))
                          }
                        />
                      </div>
                      <div
                        role="radiogroup"
                        aria-label={t('config.verdicts.palette')}
                        className="flex flex-wrap gap-2.5"
                      >
                        {PALETTE.map((colour) => (
                          <button
                            key={colour}
                            type="button"
                            role="radio"
                            aria-checked={
                              draft.colour.toLowerCase() ===
                              colour.toLowerCase()
                            }
                            aria-label={colour}
                            onClick={() => setDraft((d) => ({ ...d, colour }))}
                            style={{ backgroundColor: colour }}
                            className={cx(
                              'size-5 rounded-full',
                              draft.colour.toLowerCase() ===
                                colour.toLowerCase() &&
                                'ring-2 ring-text ring-offset-2',
                            )}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </FormField>
              </div>
            </div>
            <FormField
              label={t('config.verdicts.name')}
              error={
                errors.name ? t('config.verdicts.nameRequired') : undefined
              }
            >
              {(control) => (
                <TextField
                  {...control}
                  value={draft.name}
                  onChange={(event) =>
                    setDraft((d) => ({ ...d, name: event.target.value }))
                  }
                />
              )}
            </FormField>
            <FormField
              label={t('config.verdicts.explanation')}
              hint={t('config.verdicts.explanationHint')}
            >
              {(control) => (
                <Textarea
                  {...control}
                  rows={3}
                  value={draft.description}
                  onChange={(event) =>
                    setDraft((d) => ({ ...d, description: event.target.value }))
                  }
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
