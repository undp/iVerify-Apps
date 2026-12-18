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
