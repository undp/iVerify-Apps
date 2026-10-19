import { CreditCard, Pencil, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { Dialog } from '../../components/dialog';
import { RowMenu } from '../../components/dropdown-menu';
import { FormField } from '../../components/form-field';
import { SortableList } from '../../components/sortable-list';
import { Textarea } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import {
  INTAKE_CRITERIA,
  REVIEW_CRITERIA,
  type CriterionConfig,
} from '../../mocks/data';
import {
  DialogTabs,
  LanguageChips,
  ListCard,
  SectionHeader,
  TranslationBlocks,
} from './config-parts';
import { TRANSLATION_LANGUAGES } from './translation-languages';

export type CriteriaKind = 'intake' | 'review';

function CriterionDialog({
  kind,
  open,
  criterion,
  onClose,
}: {
  kind: CriteriaKind;
  open: boolean;
  criterion: CriterionConfig | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [tab, setTab] = useState('details');
  const [text, setText] = useState('');
  const [translations, setTranslations] = useState<
    Record<string, Record<string, string>>
  >({
    fr: { text: '' },
    es: { text: '' },
  });
  const [error, setError] = useState(false);
  const [seen, setSeen] = useState<string | null>(null);

  const key = open ? (criterion?.id ?? 'new') : null;
  if (key !== seen) {
    setSeen(key);
    if (key) {
      setText(criterion?.text ?? '');
      setTranslations({ fr: { text: '' }, es: { text: '' } });
      setTab('details');
      setError(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={t(`config.${kind}.${criterion ? 'editTitle' : 'addTitle'}`)}
      icon={<CreditCard />}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={() => {
              if (!text.trim()) {
                setError(true);
                setTab('details');
                return;
              }
              toast.success(t(`config.${kind}.saved`));
              onClose();
            }}
          >
            {t('common.save')}
          </Button>
        </>
      }
    >
      <DialogTabs
        tab={tab}
        onTab={setTab}
        details={
          <FormField
            label={t('config.criteria.text')}
            error={error ? t('config.criteria.textRequired') : undefined}
          >
            {(control) => (
              <Textarea
                {...control}
                rows={3}
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  setError(false);
                }}
              />
            )}
          </FormField>
        }
        language={
          <TranslationBlocks
            intro={t(`config.${kind}.translateIntro`)}
            languages={TRANSLATION_LANGUAGES}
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
  );
}

/**
 * Configurations / Intake criteria and Editorial review criteria: the checklists, in the order they are shown.
 * Drag a row by its handle (or focus the handle and use the arrow keys) to move it.
 */
export function CriteriaTab({ kind }: { kind: CriteriaKind }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [items, setItems] = useState<CriterionConfig[]>(
    kind === 'intake' ? INTAKE_CRITERIA : REVIEW_CRITERIA,
  );
  const [dialog, setDialog] = useState<{
    criterion: CriterionConfig | null;
  } | null>(null);
  const [removing, setRemoving] = useState<CriterionConfig | null>(null);

  return (
    <div className="flex flex-col gap-6">
      <SectionHeader
        title={t(`config.${kind}.title`)}
        hint={t(`config.${kind}.hint`)}
        addLabel={t(`config.${kind}.add`)}
        onAdd={() => setDialog({ criterion: null })}
      />
      <SortableList
        label={t(`config.${kind}.title`)}
        items={items}
        onReorder={(ids) =>
          setItems((all) =>
            ids.flatMap((id) => all.filter((item) => item.id === id)),
          )
        }
      >
        {(item, handle, index) => (
          <ListCard className="flex items-center gap-4 !py-4">
            {handle}
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[13px] text-text-muted">
              {index + 1}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="text-[13px] text-text">{item.text}</span>
              <LanguageChips translations={item.translations} />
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
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          if (!removing) return;
          setItems((all) => all.filter((item) => item.id !== removing.id));
          toast.success(t(`config.${kind}.removed`));
          setRemoving(null);
        }}
      >
        {t('config.criteria.removeBody')}
      </ConfirmDialog>
    </div>
  );
}
