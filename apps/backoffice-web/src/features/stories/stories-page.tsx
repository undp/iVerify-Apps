import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../components/page-header';
import { StoryList } from './story-list';

/** Stories: every admitted claim in the fact-check process (design frame "Story"). */
export function StoriesPage() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={t('stories.title')}
        description={t('stories.description')}
      />
      <StoryList archived={false} />
    </div>
  );
}
