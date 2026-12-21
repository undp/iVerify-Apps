import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useAuth } from '../../auth/auth-context';
import { PageHeader } from '../../components/page-header';
import { Tabs } from '../../components/tabs';
import { CategoriesTab } from './categories-tab';
import { CriteriaTab } from './criteria-tab';
import { LanguagesTab } from './languages-tab';
import { StoryTab } from './story-tab';
import { TiplineTab } from './tipline-tab';
import { VerdictsTab } from './verdicts-tab';
import { SavedFiltersTab } from '../saved-filters/saved-filters-tab';
import { MigrationTab } from '../migration/migration-tab';
import { useMigrationUnlock } from '../migration/unlock';

const TABS = [
  'verdicts',
  'categories',
  'intake',
  'review',
  'final',
  'languages',
  'story',
  'tipline',
  'savedFilters',
  'migration',
] as const;
type TabKey = (typeof TABS)[number];

/**
 * Settings / Configurations: the lists the portal uses, in nine tabs, and a tenth, Migration, that is not there until
 * a person who may import stories has shown it. The open tab is in the address (`?tab=`).
 */
export function ConfigurationsPage() {
  const { t } = useTranslation();
  const { user, can } = useAuth();
  const [params, setParams] = useSearchParams();
  const showsMigration =
    useMigrationUnlock(user?.id).unlocked && can('story.import');
  const shown = TABS.filter((key) => key !== 'migration' || showsMigration);
  const asked = params.get('tab');
  const tab: TabKey = shown.includes(asked as TabKey)
    ? (asked as TabKey)
    : 'verdicts';

  const content: Record<TabKey, React.ReactNode> = {
    verdicts: <VerdictsTab />,
    categories: <CategoriesTab />,
    intake: <CriteriaTab kind="intake" />,
    review: <CriteriaTab kind="review" />,
    final: <CriteriaTab kind="final" />,
    languages: <LanguagesTab />,
    story: <StoryTab />,
    tipline: <TiplineTab />,
    savedFilters: <SavedFiltersTab />,
    migration: <MigrationTab />,
  };

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        crumbs={[
          { label: t('nav.settings') },
          { label: t('nav.configurations') },
        ]}
        title={t('config.title')}
        description={t('config.description')}
      />
      <Tabs
        label={t('config.title')}
        value={tab}
        onValueChange={(value) => setParams({ tab: value }, { replace: true })}
        tabs={shown.map((key) => ({
          value: key,
          label: t(`config.tabs.${key}`),
          content: content[key],
        }))}
      />
    </div>
  );
}
