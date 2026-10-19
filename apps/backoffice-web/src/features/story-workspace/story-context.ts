import { useOutletContext } from 'react-router';
import type { Story } from './story-api';
import type { StoryFacts } from './story-facts';

/** What every step of a story's workspace is given by the layout above it. */
export interface StoryContext {
  story: Story;
  facts: StoryFacts;
}

export const useStoryContext = () => useOutletContext<StoryContext>();
