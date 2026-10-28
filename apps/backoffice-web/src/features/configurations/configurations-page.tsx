import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { PageHeader } from '../../components/page-header';
import { Tabs } from '../../components/tabs';
import { CategoriesTab } from './categories-tab';
import { CriteriaTab } from './criteria-tab';
import { LanguagesTab } from './languages-tab';
import { StoryTab } from './story-tab';
import { TiplineTab } from './tipline-tab';
import { VerdictsTab } from './verdicts-tab';
import { SavedFiltersTab } from '../saved-filters/saved-filters-tab';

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
] as const;
type TabKey = (typeof TABS)[number];

/** Settings / Configurations: the lists the portal uses, in nine tabs. The open tab is in the address (`?tab=`). */
export function ConfigurationsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const asked = params.get('tab');
  const tab: TabKey = TABS.includes(asked as TabKey)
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
        tabs={TABS.map((key) => ({
          value: key,
          label: t(`config.tabs.${key}`),
          content: content[key],
        }))}
      />
    </div>
  );
}
