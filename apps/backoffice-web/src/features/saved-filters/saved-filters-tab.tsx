import { Pencil, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { RowMenu } from '../../components/dropdown-menu';
import { EmptyState } from '../../components/empty-state';
import { QueryError } from '../../components/query-error';
import { Skeleton } from '../../components/spinner';
import { useToast } from '../../components/toast-context';
import {
  LanguageChips,
  ListCard,
  SectionHeader,
} from '../configurations/config-parts';
import { useTranslationLanguages } from '../configurations/translation-languages';
import { FolderIcon } from './folder-icon';
import { SavedFilterDialog } from './saved-filter-dialog';
import {
  useAdminSavedFilters,
  useSavedFilterActions,
  type AdminSavedFilterItem,
  type SavedFilterScope,
} from './saved-filters-api';

const SCOPES: SavedFilterScope[] = ['INTAKE', 'STORY'];

/**
 * Configurations / Saved filters: the folders under Intake and Stories. They are made with the Save filter button of those
 * lists; here they are renamed, recoloured, given names in the other languages, or removed.
 */
export function SavedFiltersTab() {
  const { t } = useTranslation();
  const toast = useToast();
  const saved = useAdminSavedFilters();
  const languages = useTranslationLanguages();
  const { remove } = useSavedFilterActions();
  const [editing, setEditing] = useState<AdminSavedFilterItem | null>(null);
  const [removing, setRemoving] = useState<AdminSavedFilterItem | null>(null);
  const items = saved.data ?? [];

  return (
    <div className="flex flex-col gap-6">
      <SectionHeader
        title={t('config.savedFilters.title')}
        hint={t('config.savedFilters.hint')}
      />
      {saved.isError && !saved.data ? (
        <QueryError error={saved.error} onRetry={() => void saved.refetch()} />
      ) : saved.isPending ? (
        <Skeleton className="h-16 w-full" />
      ) : items.length === 0 ? (
        <EmptyState
          title={t('config.savedFilters.empty')}
          description={t('config.savedFilters.emptyHint')}
        />
      ) : (
        SCOPES.map((scope) => {
          const inScope = items.filter((item) => item.scope === scope);
          if (!inScope.length) return null;
          return (
            <section key={scope} className="flex flex-col gap-3">
              <h3 className="text-xs font-semibold tracking-wider text-text-muted uppercase">
                {t(`savedFilters.lists.${scope}`)}
              </h3>
              {inScope.map((item) => (
                <ListCard
                  key={item.id}
                  className="flex items-center justify-between gap-6"
                >
                  <div className="flex min-w-0 flex-wrap items-center gap-3">
                    <FolderIcon
                      scope={item.scope}
                      colour={item.colour}
                      className="size-5"
                    />
                    <b className="truncate text-[15px] font-semibold text-text">
                      {item.name}
                    </b>
                    <LanguageChips
                      translations={Object.fromEntries(
                        languages.map((language) => [
                          language.code,
                          !item.translations.find(
                            (one) => one.languageCode === language.code,
                          )?.nameInherited,
                        ]),
                      )}
                    />
                  </div>
                  <div className="flex shrink-0 items-center gap-6">
                    <span className="text-[15px] text-text-muted">
                      {t('config.savedFilters.filters', {
                        count: item.filters.length,
                      })}
                    </span>
                    <RowMenu
                      name={item.name}
                      items={[
                        {
                          label: t('config.edit'),
                          icon: <Pencil />,
                          onSelect: () => setEditing(item),
                        },
                        {
                          label: t('config.remove'),
                          icon: <X />,
                          danger: true,
                          onSelect: () => setRemoving(item),
                        },
                      ]}
                    />
                  </div>
                </ListCard>
              ))}
            </section>
          );
        })
      )}
      <SavedFilterDialog
        open={!!editing}
        scope={editing?.scope ?? 'INTAKE'}
        savedFilter={editing}
        onClose={() => setEditing(null)}
      />
      <ConfirmDialog
        open={!!removing}
        title={t('config.savedFilters.removeTitle')}
        confirmLabel={t('config.remove')}
        busy={remove.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          if (!removing) return;
          remove.mutate(removing.id, {
            onSuccess: () =>
              toast.success(t('savedFilters.removed', { name: removing.name })),
            onSettled: () => setRemoving(null),
          });
        }}
      >
        {t('config.savedFilters.removeBody')}
      </ConfirmDialog>
    </div>
  );
}
