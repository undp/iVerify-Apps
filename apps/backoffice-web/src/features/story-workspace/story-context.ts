import { useOutletContext, useParams } from 'react-router';
import { STORIES, STORY_DETAIL, type StoryDetail } from '../../mocks/data';

/** What every step of a story's workspace is given by the layout above it. */
export interface StoryContext {
  story: StoryDetail;
}

export const useStoryContext = () => useOutletContext<StoryContext>();

/**
 * The story the address names. The sample data has one full story; any other ID gets its title with the same body,
 * and an ID that is no story's gives `null` (the layout then shows "not found").
 */
export function useStoryFromRoute(): StoryDetail | null {
  const { storyId = '' } = useParams();
  const id = storyId.toUpperCase();
  if (id === STORY_DETAIL.id) return STORY_DETAIL;
  const summary = STORIES.find((story) => story.id === id);
  return summary
    ? {
        ...STORY_DETAIL,
        id: summary.id,
        title: summary.title,
        category: summary.category,
      }
    : null;
}
