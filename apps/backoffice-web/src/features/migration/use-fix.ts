import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/auth-context';
import {
  useAdminCategories,
  useAdminVerdicts,
  useConfigActions,
  useLanguages,
} from '../configurations/configurations-api';
import { useMigrationSetup, type Connection } from './migration-api';

export type Kind = 'verdict' | 'category';

/** A new verdict starts a neutral grey; its colour is changed in Configurations, Verdicts */
const NEW_VERDICT_COLOUR = '#6b7280';

/**
 * A verdict must have an English description, so a new one gets this until someone writes the real one in
 * Configurations, Verdicts (a category needs none).
 */
const NEW_VERDICT_DESCRIPTION = 'Added from Meedan Check';

/** The name a Meedan name was mapped to, if it was (own keys only: a name like "constructor" is no mapping) */
export const mappedTo = (
  connection: Connection,
  kind: Kind,
  name: string,
): string | undefined => {
  const aliases =
    kind === 'verdict' ? connection.verdictAliases : connection.categoryAliases;
  return Object.hasOwn(aliases, name) ? aliases[name] : undefined;
};

/** What is chosen for a Meedan name that is not here: add it as new, or use one that is here. */
export type Choice = { kind: 'add' } | { kind: 'use'; name: string };

export const choiceValue = (choice: Choice | undefined): string =>
  !choice ? '' : choice.kind === 'add' ? 'add' : `use:${choice.name}`;

export const choiceOf = (value: string): Choice | undefined =>
  value === 'add'
    ? { kind: 'add' }
    : value.startsWith('use:')
      ? { kind: 'use', name: value.slice(4) }
      : undefined;

/**
 * What the fix step can do about a verdict or category that Meedan has and this back office does not: add it as new
 * (it asks first, and needs `config.manage`), or say that the Meedan name stands for one that is here (kept in the
 * connection of the screen, for the next check and the import).
 */
export function useFix(
  connection: Connection,
  onConnection: (connection: Connection) => void,
) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const setup = useMigrationSetup();
  const languages = useLanguages();
  const verdicts = useAdminVerdicts();
  const categories = useAdminCategories();
  const { createVerdict, createCategory } = useConfigActions();

  const english = (item: {
    name: string;
    translations: { languageCode: string; name: string }[];
  }) =>
    item.translations.find((text) => text.languageCode === 'en')?.name ??
    item.name;

  /** The English names of what is here, to choose from */
  const existing = (kind: Kind): string[] =>
    ((kind === 'verdict' ? verdicts.data : categories.data) ?? []).map(english);

  /** The texts of a new one: English as the Meedan name, and the language of the site too when it is one of ours */
  const translations = (name: string, description?: string) => {
    const site = setup.data?.serverLanguage ?? 'en';
    const known = (languages.data ?? []).some(
      (language) => language.code === site,
    );
    return [
      { languageCode: 'en', name, ...(description ? { description } : {}) },
      ...(site !== 'en' && known ? [{ languageCode: site, name }] : []),
    ];
  };

  const addNew = async (kind: Kind, name: string): Promise<void> => {
    if (kind === 'verdict') {
      await createVerdict.mutateAsync({
        colour: NEW_VERDICT_COLOUR,
        translations: translations(name, NEW_VERDICT_DESCRIPTION),
      });
    } else {
      await createCategory.mutateAsync({ translations: translations(name) });
    }
  };

  const useExisting = (kind: Kind, name: string, target: string): void => {
    const key = kind === 'verdict' ? 'verdictAliases' : 'categoryAliases';
    onConnection({
      ...connection,
      [key]: { ...connection[key], [name]: target },
    });
  };

  return {
    mayAdd: can('config.manage'),
    existing,
    addNew,
    useExisting,
    label: (kind: Kind) => t(`migration.fix.kind.${kind}`),
  };
}
