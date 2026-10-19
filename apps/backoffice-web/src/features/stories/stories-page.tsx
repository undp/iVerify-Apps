import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../components/page-header';
import { useToast } from '../../components/toast-context';
import { STORIES, type StorySummary } from '../../mocks/data';
import { StoryList } from './story-list';

/** Stories: every admitted claim in the fact-check process (design frame "Story"). */
export function StoriesPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const [rows, setRows] = useState<StorySummary[]>(STORIES);
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={t('stories.title')}
        description={t('stories.description')}
      />
      <StoryList
        rows={rows}
        mode="active"
        onAssign={(story, assignee) => {
          setRows((all) =>
            all.map((row) =>
              row.id === story.id ? { ...row, assignee } : row,
            ),
          );
          toast.success(
            t('stories.assigned', { id: story.id, name: assignee }),
          );
        }}
      />
    </div>
  );
}
