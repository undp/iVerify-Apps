import { CreditCard, Pencil, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { describeError } from '../../api/errors';
import { CategoryChip } from '../../components/badge';
import { Button } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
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
import {
  DialogTabs,
  LanguageChips,
  ListCard,
  SectionHeader,
  TranslationBlocks,
} from './config-parts';
import {
  useAdminCategories,
  useConfigActions,
  type CategoryItem,
} from './configurations-api';
import {
  nameDraftOf,
  nameTranslationsOf,
  type NameDraft,
} from './translation-drafts';
import { useTranslationLanguages } from './translation-languages';

function CategoryDialog({
  open,
  category,
  onClose,
}: {
  open: boolean;
  category: CategoryItem | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const languages = useTranslationLanguages();
  const { createCategory, updateCategory } = useConfigActions();
  const [tab, setTab] = useState('details');
  const [draft, setDraft] = useState<NameDraft>(nameDraftOf(undefined));
  const [error, setError] = useState(false);
  // The API refused the name because another category has it
  const [taken, setTaken] = useState(false);
  const [seen, setSeen] = useState<string | null>(null);
  const saving = createCategory.isPending || updateCategory.isPending;
  const dirty =
    JSON.stringify(draft) !==
    JSON.stringify(nameDraftOf(category?.translations));
  const unsaved = useUnsavedClose(dirty, onClose);

  const key = open ? (category?.id ?? 'new') : null;
  if (key !== seen) {
    setSeen(key);
    if (key) {
      setDraft(nameDraftOf(category?.translations));
      setTab('details');
      setError(false);
      setTaken(false);
    }
  }

  const save = async () => {
    if (!draft.name.trim()) {
      setError(true);
      setTab('details');
      return;
    }
    const translations = nameTranslationsOf(draft, languages);
    try {
      if (category) {
        await updateCategory.mutateAsync({ id: category.id, translations });
      } else {
        await createCategory.mutateAsync({ translations });
      }
      toast.success(t('config.categories.saved', { name: draft.name.trim() }));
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
        size="lg"
        title={t(
          category
            ? 'config.categories.editTitle'
            : 'config.categories.addTitle',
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
            <div className="flex flex-col gap-5">
              <FormField
                label={t('config.categories.name')}
                required
                error={
                  error
                    ? t('config.categories.nameRequired')
                    : taken
                      ? t('config.categories.nameTaken')
                      : undefined
                }
              >
                {(control) => (
                  <TextField
                    {...control}
                    value={draft.name}
                    onChange={(event) => {
                      setDraft((d) => ({ ...d, name: event.target.value }));
                      setError(false);
                      setTaken(false);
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
                      setDraft((d) => ({
                        ...d,
                        description: event.target.value,
                      }))
                    }
                  />
                )}
              </FormField>
            </div>
          }
          language={
            <TranslationBlocks
              intro={t('config.categories.translateIntro')}
              languages={languages}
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
      {unsaved.dialog}
    </>
  );
}

/** Configurations / Categories: the topics stories are filed under, with how many stories each holds. */
export function CategoriesTab() {
  const { t } = useTranslation();
  const toast = useToast();
  const categories = useAdminCategories();
  const languages = useTranslationLanguages();
  const { removeCategory, reorderCategories } = useConfigActions();
  const [dialog, setDialog] = useState<{
    category: CategoryItem | null;
  } | null>(null);
  const [removing, setRemoving] = useState<CategoryItem | null>(null);
  // The order just chosen, shown until the API has answered, so a row does not jump back and forth
  const [order, setOrder] = useState<string[] | null>(null);
  const items = order
    ? order.flatMap((id) => (categories.data ?? []).filter((c) => c.id === id))
    : (categories.data ?? []);

  return (
    <div className="flex flex-col gap-6">
      <SectionHeader
        title={t('config.categories.title')}
        hint={t('config.categories.hint')}
        addLabel={t('config.categories.add')}
        onAdd={() => setDialog({ category: null })}
      />
      {categories.isError && !categories.data ? (
        <QueryError
          error={categories.error}
          onRetry={() => void categories.refetch()}
        />
      ) : categories.isPending ? (
        <Skeleton className="h-16 w-full" />
      ) : (
        <SortableList
          label={t('config.categories.title')}
          items={items}
          onReorder={(ids) => {
            setOrder(ids);
            reorderCategories.mutate(ids, {
              onSettled: () => setOrder(null),
            });
          }}
        >
          {(category, handle) => (
            <ListCard className="flex items-center gap-4">
              {handle}
              <div className="flex min-w-0 flex-1 items-center justify-between gap-6">
                <div className="flex min-w-0 flex-col gap-1.5">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <CategoryChip className="max-w-full rounded-md bg-surface text-[15px]">
                      {category.name}
                    </CategoryChip>
                    <LanguageChips
                      translations={Object.fromEntries(
                        languages.map((language) => [
                          language.code,
                          !category.translations.find(
                            (item) => item.languageCode === language.code,
                          )?.nameInherited,
                        ]),
                      )}
                    />
                  </div>
                  <p className="pl-1 text-[15px] text-text-muted">
                    {category.description}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-6">
                  <span className="text-[15px] whitespace-nowrap text-text-muted">
                    {t('config.categories.stories', {
                      count: category.storyCount,
                    })}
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
              </div>
            </ListCard>
          )}
        </SortableList>
      )}
      <CategoryDialog
        open={!!dialog}
        category={dialog?.category ?? null}
        onClose={() => setDialog(null)}
      />
      <ConfirmDialog
        open={!!removing}
        title={t('config.categories.removeTitle')}
        confirmLabel={t('config.remove')}
        busy={removeCategory.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          if (!removing) return;
          if (removing.storyCount > 0) {
            toast.warning(
              t('config.categories.inUse', { name: removing.name }),
            );
            setRemoving(null);
            return;
          }
          removeCategory.mutate(removing.id, {
            onSuccess: () =>
              toast.success(
                t('config.categories.removed', { name: removing.name }),
              ),
            onSettled: () => setRemoving(null),
          });
        }}
      >
        {t('config.categories.removeBody')}
      </ConfirmDialog>
    </div>
  );
}
