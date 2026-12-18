/** The flags a story can carry, as the API names them (see StoryFlag in the schema). */
export type StoryFlagName = 'SENSITIVE' | 'MANIPULATION';

export const STORY_FLAG_NAMES: readonly StoryFlagName[] = [
  'SENSITIVE',
  'MANIPULATION',
];
