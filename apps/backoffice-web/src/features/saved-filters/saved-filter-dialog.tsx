import { Bookmark } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { describeError } from '../../api/errors';
import { Button } from '../../components/button';
import { ColourField } from '../../components/colour-field';
import { Dialog } from '../../components/dialog';
import { FormField } from '../../components/form-field';
import { TextField } from '../../components/text-field';
import { useToast } from '../../components/toast-context';
import { isHexColour } from '../../lib/colour';
import { formatDate } from '../../lib/format';
import { periodOf, type FilterValue } from '../../lib/saved-filters';
import { DialogTabs, TranslationBlocks } from '../configurations/config-parts';
import { useTranslationLanguages } from '../configurations/translation-languages';
import {
  useSavedFilterActions,
  type AdminSavedFilterItem,
  type SavedFilterScope,
} from './saved-filters-api';

const DEFAULT_COLOUR = '#0385CA';

interface Draft {
  name: string;
  colour: string;
  /** What is written in each language but English; empty goes back to the text of its base language */
  translations: Record<string, string>;
}

const draftOf = (saved: AdminSavedFilterItem | null | undefined): Draft => ({
  name:
    saved?.translations.find((item) => item.languageCode === 'en')?.name ?? '',
  colour: saved?.colour ?? DEFAULT_COLOUR,
  translations: Object.fromEntries(
    (saved?.translations ?? [])
      .filter((item) => item.languageCode !== 'en')
      .map((item) => [item.languageCode, item.nameInherited ? '' : item.name]),
  ),
});

/**
 * Save filter (and, with `savedFilter`, Edit saved filter): the folder name and a colour, and in the next tab the name in
 * the other languages, like the other settings. Saving makes the filters now set on a list a folder under Intake or Stories
 * for everyone to use; editing changes only its name and colour, never what it filters by.
 */
export function SavedFilterDialog({
  open,
  scope,
  filters = [],
  savedFilter = null,
  onClose,
}: {
  open: boolean;
  scope: SavedFilterScope;
  /** What to save, as `valuesToSave` gives it; not used when editing */
  filters?: FilterValue[];
  savedFilter?: AdminSavedFilterItem | null;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const languages = useTranslationLanguages();
  const { create, update } = useSavedFilterActions();
  const [tab, setTab] = useState('details');
  const [draft, setDraft] = useState<Draft>(draftOf(null));
  const [errors, setErrors] = useState<{ name?: boolean; colour?: boolean }>(
    {},
  );
  const [seen, setSeen] = useState<string | null>(null);
  const saving = create.isPending || update.isPending;

  const key = open ? (savedFilter?.id ?? 'new') : null;
  if (key !== seen) {
    setSeen(key);
    if (key) {
      setDraft(draftOf(savedFilter));
      setTab('details');
      setErrors({});
    }
  }

  const language = i18n.resolvedLanguage ?? 'en';
  const period = periodOf(filters);
  const from = filters.find((filter) => filter.key === 'from')?.value;
  const to = filters.find((filter) => filter.key === 'to')?.value;

  const save = async () => {
    const next = {
      name: !draft.name.trim(),
      colour: !isHexColour(draft.colour),
    };
    setErrors(next);
    if (next.name || next.colour) {
      setTab('details');
      return;
    }
    const translations = [
      { languageCode: 'en', name: draft.name.trim() },
      ...languages.map((item) => ({
        languageCode: item.code,
        name: draft.translations[item.code]?.trim() || null,
      })),
    ];
    try {
      if (savedFilter) {
        await update.mutateAsync({
          id: savedFilter.id,
          colour: draft.colour,
          translations,
        });
      } else {
        await create.mutateAsync({
          scope,
          colour: draft.colour,
          filters,
          translations,
        });
      }
      toast.success(
        t(savedFilter ? 'savedFilters.updated' : 'savedFilters.saved', {
          name: draft.name.trim(),
        }),
      );
      onClose();
    } catch (failure) {
      toast.error(describeError(failure, t));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && !saving && onClose()}
      locked={saving}
      size="lg"
      title={t(
        savedFilter
          ? 'savedFilters.dialog.editTitle'
          : 'savedFilters.dialog.addTitle',
      )}
      icon={<Bookmark />}
      footer={
        <>
          <Button variant="secondary" disabled={saving} onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button loading={saving} onClick={() => void save()}>
            {t(
              savedFilter ? 'config.saveChanges' : 'savedFilters.dialog.submit',
            )}
          </Button>
        </>
      }
    >
      <DialogTabs
        tab={tab}
        onTab={setTab}
        details={
          <div className="flex flex-col gap-5">
            {!savedFilter && (
              <p className="rounded-md border border-line bg-surface px-3 py-2 text-[13px] leading-5 text-text-muted">
                {t('savedFilters.dialog.intro', {
                  list: t(`savedFilters.lists.${scope}`),
                })}{' '}
                {period
                  ? t('savedFilters.dialog.relative', {
                      period: t(`common.period.presets.${period}`),
                    })
                  : from || to
                    ? t('savedFilters.dialog.fixed', {
                        from: from ? formatDate(from, language) : '…',
                        to: to ? formatDate(to, language) : '…',
                      })
                    : null}
              </p>
            )}
            <FormField
              label={t('savedFilters.dialog.name')}
              required
              error={
                errors.name ? t('savedFilters.dialog.nameRequired') : undefined
              }
            >
              {(control) => (
                <TextField
                  {...control}
                  maxLength={100}
                  value={draft.name}
                  onChange={(event) => {
                    setDraft((d) => ({ ...d, name: event.target.value }));
                    setErrors((e) => ({ ...e, name: false }));
                  }}
                />
              )}
            </FormField>
            <ColourField
              label={t('savedFilters.dialog.colour')}
              hint={t('savedFilters.dialog.colourHint')}
              error={
                errors.colour
                  ? t('savedFilters.dialog.colourInvalid')
                  : undefined
              }
              paletteLabel={t('config.verdicts.palette')}
              value={draft.colour}
              onChange={(colour) => {
                setDraft((d) => ({ ...d, colour }));
                setErrors((e) => ({ ...e, colour: false }));
              }}
            />
          </div>
        }
        language={
          <TranslationBlocks
            intro={t('savedFilters.dialog.translateIntro')}
            languages={languages}
            fields={[
              {
                key: 'name',
                label: (languageName) =>
                  t('savedFilters.dialog.languageName', {
                    language: languageName,
                  }),
              },
            ]}
            values={Object.fromEntries(
              Object.entries(draft.translations).map(([code, name]) => [
                code,
                { name },
              ]),
            )}
            onChange={(code, _field, value) =>
              setDraft((d) => ({
                ...d,
                translations: { ...d.translations, [code]: value },
              }))
            }
          />
        }
      />
    </Dialog>
  );
}
