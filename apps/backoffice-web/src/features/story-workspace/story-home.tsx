import { Navigate } from 'react-router';
import { lower } from './story-api';
import { useStoryContext } from './story-context';

/** A story opened without a step opens at the step it is waiting in. */
export function StoryHome() {
  const { story } = useStoryContext();
  const status = lower(story.status);
  const step =
    status === 'ready_for_review'
      ? 'review'
      : status === 'final_approval'
        ? 'approval'
        : status === 'published' || status === 'unpublished'
          ? 'published'
          : 'research';
  return <Navigate to={step} replace />;
}
