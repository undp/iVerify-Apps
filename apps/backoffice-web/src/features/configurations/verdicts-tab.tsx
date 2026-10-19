import { CreditCard, Pencil, Upload, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { cx } from '../../components/cx';
import { Dialog } from '../../components/dialog';
import { RowMenu } from '../../components/dropdown-menu';
import { FormField } from '../../components/form-field';
import { Textarea, TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import { VerdictGauge } from '../../components/verdict-badge';
import { VERDICTS, type VerdictConfig } from '../../mocks/data';
import {
  DialogTabs,
  LanguageChips,
  ListCard,
  SectionHeader,
  TranslationBlocks,
} from './config-parts';
import { TRANSLATION_LANGUAGES } from './translation-languages';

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
  translations: Record<string, Record<string, string>>;
};

const emptyDraft = (verdict?: VerdictConfig): Draft => ({
  colour: '#EA8A3C',
  name: verdict?.name ?? '',
  description: verdict?.description ?? '',
  translations: {
    fr: { name: verdict?.translations.fr ?? '', description: '' },
    es: { name: verdict?.translations.es ?? '', description: '' },
  },
});

function VerdictDialog({
  open,
  verdict,
  onClose,
}: {
  open: boolean;
  verdict: VerdictConfig | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [tab, setTab] = useState('details');
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [errors, setErrors] = useState<{ name?: boolean; colour?: boolean }>(
    {},
  );
  const [seen, setSeen] = useState<string | null>(null);

  const key = open ? (verdict?.id ?? 'new') : null;
  if (key !== seen) {
    setSeen(key);
    if (key) {
      setDraft(emptyDraft(verdict ?? undefined));
      setTab('details');
      setErrors({});
    }
  }

  const save = () => {
    const next = { name: !draft.name.trim(), colour: !HEX.test(draft.colour) };
    setErrors(next);
    if (next.name || next.colour) {
      setTab('details');
      return;
    }
    toast.success(t('config.verdicts.saved', { name: draft.name.trim() }));
    onClose();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      size="lg"
      title={t(
        verdict ? 'config.verdicts.editTitle' : 'config.verdicts.addTitle',
      )}
      icon={<CreditCard />}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={save}>{t('config.saveChanges')}</Button>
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
                  {verdict ? (
                    <VerdictGauge kind={verdict.kind} className="size-14" />
                  ) : (
                    <Upload className="size-6" />
                  )}
                </span>
                <span className="text-xs text-text-muted">
                  {t('config.verdicts.preview')}
                </span>
              </div>
              <div className="flex flex-1 flex-col gap-5">
                <div className="flex flex-col items-start gap-2">
                  <span className="text-sm font-semibold text-slate-700">
                    {t('config.verdicts.icon')}{' '}
                    <span className="text-danger">*</span>
                  </span>
                  <Button variant="secondary" size="sm" className="gap-2">
                    <Upload aria-hidden="true" className="size-3.5" />
                    {t('config.verdicts.upload')}
                  </Button>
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
            languages={TRANSLATION_LANGUAGES}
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
  const [verdicts, setVerdicts] = useState<VerdictConfig[]>(VERDICTS);
  const [dialog, setDialog] = useState<{
    verdict: VerdictConfig | null;
  } | null>(null);
  const [removing, setRemoving] = useState<VerdictConfig | null>(null);

  return (
    <div className="flex flex-col gap-6">
      <SectionHeader
        title={t('config.verdicts.title')}
        hint={t('config.verdicts.hint')}
        addLabel={t('config.verdicts.add')}
        onAdd={() => setDialog({ verdict: null })}
      />
      <div className="flex flex-col gap-4">
        {verdicts.map((verdict) => (
          <ListCard key={verdict.id} className="flex items-start gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-surface">
              <VerdictGauge kind={verdict.kind} className="size-8" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <b className="text-[15px] font-semibold text-text">
                {verdict.name}
              </b>
              <p className="text-[13px] text-text-muted">
                {verdict.description}
              </p>
              <LanguageChips
                translations={{
                  fr: !!verdict.translations.fr,
                  es: !!verdict.translations.es,
                }}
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
        ))}
      </div>
      <VerdictDialog
        open={!!dialog}
        verdict={dialog?.verdict ?? null}
        onClose={() => setDialog(null)}
      />
      <ConfirmDialog
        open={!!removing}
        title={t('config.verdicts.removeTitle')}
        confirmLabel={t('config.remove')}
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          if (!removing) return;
          setVerdicts((all) => all.filter((item) => item.id !== removing.id));
          toast.success(t('config.verdicts.removed', { name: removing.name }));
          setRemoving(null);
        }}
      >
        {t('config.verdicts.removeBody')}
      </ConfirmDialog>
    </div>
  );
}
