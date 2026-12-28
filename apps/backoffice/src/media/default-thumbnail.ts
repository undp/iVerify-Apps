import { solidPng } from './image-info';

/** Where the default thumbnail is kept in storage: always the same name, whatever it looks like. */
export const DEFAULT_THUMBNAIL_KEY = 'defaults/story-thumbnail';

/** Where a story's picture is kept: a name made from the story's ID (STORY-2026-001). */
export const storyImageKey = (storyId: string): string =>
  `stories/${storyId.toLowerCase()}`;

/** The thumbnail that ships with the installation, so there is always one: a flat grey 16:9 picture. */
export const deliveredThumbnail = (): Buffer =>
  solidPng(1280, 720, [214, 218, 224]);
