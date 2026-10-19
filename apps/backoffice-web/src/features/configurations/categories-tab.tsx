import { CreditCard, Pencil, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/button';
import { CategoryChip } from '../../components/badge';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { Dialog } from '../../components/dialog';
import { RowMenu } from '../../components/dropdown-menu';
import { FormField } from '../../components/form-field';
import { Textarea, TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import { CATEGORIES, type CategoryConfig } from '../../mocks/data';
import {
  DialogTabs,
  LanguageChips,
  ListCard,
  SectionHeader,
  TranslationBlocks,
} from './config-parts';
import { TRANSLATION_LANGUAGES } from './translation-languages';

type Draft = {
  name: string;
  description: string;
  translations: Record<string, Record<string, string>>;
};

const emptyDraft = (category?: CategoryConfig): Draft => ({
  name: category?.name ?? '',
  description: category?.description ?? '',
  translations: {
    fr: { name: '', description: '' },
    es: { name: '', description: '' },
  },
});

function CategoryDialog({
  open,
  category,
  onClose,
}: {
  open: boolean;
  category: CategoryConfig | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [tab, setTab] = useState('details');
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [error, setError] = useState(false);
  const [seen, setSeen] = useState<string | null>(null);

  const key = open ? (category?.id ?? 'new') : null;
  if (key !== seen) {
    setSeen(key);
    if (key) {
      setDraft(emptyDraft(category ?? undefined));
      setTab('details');
      setError(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      size="lg"
      title={t(
        category ? 'config.categories.editTitle' : 'config.categories.addTitle',
      )}
      icon={<CreditCard />}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={() => {
              if (!draft.name.trim()) {
                setError(true);
                setTab('details');
                return;
              }
              toast.success(
                t('config.categories.saved', { name: draft.name.trim() }),
              );
              onClose();
            }}
          >
            {t('config.saveChanges')}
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
              label={t('config.categories.name')}
              error={error ? t('config.categories.nameRequired') : undefined}
            >
              {(control) => (
                <TextField
                  {...control}
                  value={draft.name}
                  onChange={(event) => {
                    setDraft((d) => ({ ...d, name: event.target.value }));
                    setError(false);
                  }}
                />
              )}
            </FormField>
            <FormField label={t('config.categories.descriptionLabel')}>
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
            intro={t('config.categories.translateIntro')}
            languages={TRANSLATION_LANGUAGES}
            fields={[
              {
                key: 'name',
                label: (language) =>
                  t('config.categories.languageName', { language }),
              },
              {
                key: 'description',
                label: (language) =>
                  t('config.categories.languageDescription', { language }),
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

/** Configurations / Categories: the topics stories are filed under, with how many stories each holds. */
export function CategoriesTab() {
  const { t } = useTranslation();
  const toast = useToast();
  const [categories, setCategories] = useState<CategoryConfig[]>(CATEGORIES);
  const [dialog, setDialog] = useState<{
    category: CategoryConfig | null;
  } | null>(null);
  const [removing, setRemoving] = useState<CategoryConfig | null>(null);

  return (
    <div className="flex flex-col gap-6">
      <SectionHeader
        title={t('config.categories.title')}
        hint={t('config.categories.hint')}
        addLabel={t('config.categories.add')}
        onAdd={() => setDialog({ category: null })}
      />
      <div className="flex flex-col gap-4">
        {categories.map((category) => (
          <ListCard
            key={category.id}
            className="flex items-center justify-between gap-6"
          >
            <div className="flex min-w-0 flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <CategoryChip className="rounded-md bg-surface text-[15px]">
                  {category.name}
                </CategoryChip>
                <LanguageChips translations={category.translations} />
              </div>
              <p className="pl-1 text-[15px] text-text-muted">
                {category.description}
              </p>
            </div>
            <div className="flex items-center gap-6">
              <span className="text-[15px] text-text-muted">
                {t('config.categories.stories', { count: category.stories })}
              </span>
              <RowMenu
                name={category.name}
                items={[
                  {
                    label: t('config.edit'),
                    icon: <Pencil />,
                    onSelect: () => setDialog({ category }),
                  },
                  {
                    label: t('config.remove'),
                    icon: <X />,
                    danger: true,
                    onSelect: () => setRemoving(category),
                  },
                ]}
              />
            </div>
          </ListCard>
        ))}
      </div>
      <CategoryDialog
        open={!!dialog}
        category={dialog?.category ?? null}
        onClose={() => setDialog(null)}
      />
      <ConfirmDialog
        open={!!removing}
        title={t('config.categories.removeTitle')}
        confirmLabel={t('config.remove')}
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          if (!removing) return;
          if (removing.stories > 0) {
            toast.warning(
              t('config.categories.inUse', { name: removing.name }),
            );
          } else {
            setCategories((all) =>
              all.filter((item) => item.id !== removing.id),
            );
            toast.success(
              t('config.categories.removed', { name: removing.name }),
            );
          }
          setRemoving(null);
        }}
      >
        {t('config.categories.removeBody')}
      </ConfirmDialog>
    </div>
  );
}
