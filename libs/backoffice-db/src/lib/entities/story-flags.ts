/**
 * The flags a story can carry, which the optional questions of the intake checklist add when they are ticked at admission.
 * They are a short fixed list (their names are written in each language by the screens), so that what a flag means to
 * the system, for example that a sensitive story is reviewed by someone who may review those, cannot be changed by
 * naming things differently.
 */
export const STORY_FLAGS = ['sensitive', 'manipulation'] as const;
export type StoryFlag = (typeof STORY_FLAGS)[number];

export const isStoryFlag = (value: unknown): value is StoryFlag =>
  typeof value === 'string' &&
  (STORY_FLAGS as readonly string[]).includes(value);
