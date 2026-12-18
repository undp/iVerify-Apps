/** The flags a story can carry, as the API names them (see StoryFlag in the schema). */
export type StoryFlagName = 'SENSITIVE' | 'MANIPULATION';

/** Whether the story carries the Sensitive flag. */
export const isSensitive = (story: { flags?: readonly string[] }): boolean =>
  !!story.flags?.includes('SENSITIVE');

export const STORY_FLAG_NAMES: readonly StoryFlagName[] = [
  'SENSITIVE',
  'MANIPULATION',
];
