import { useAuth } from '../../auth/auth-context';
import { isSensitive } from '../../lib/story-flags';
import type { Story } from './story-api';

/**
 * Whether the signed-in person may work on and review the story: a story flagged as Sensitive is for those who hold the
 * permission to handle sensitive stories, besides fact-check or review. The API checks the same.
 */
export function useMayHandle(story: Pick<Story, 'flags'>): boolean {
  const { can } = useAuth();
  return !isSensitive(story) || can('story.handle_sensitive');
}

/**
 * `can` for one story: a permission counts only if, for a story flagged as Sensitive, the person may handle it too. It is
 * what publishing, taking off, archiving and the like need, as every step after the intake does.
 */
export function useCanOn(story: {
  flags?: readonly string[];
}): (permission: string) => boolean {
  const { can } = useAuth();
  const mayHandle = !isSensitive(story) || can('story.handle_sensitive');
  return (permission) => mayHandle && can(permission);
}
