import sanitizeHtml from 'sanitize-html';
import { MEGABYTE } from './evidence';

/** The pictures placed in the text of a report (the justification). Each is kept with its story and shown by its address. */

export const TEXT_IMAGE_MAX_BYTES = 5 * MEGABYTE;

/** A picture is named by what is in it, so the same picture is the same file and a different one has a new address. */
export const TEXT_IMAGE_ID = /^[a-f0-9]{32}$/;

export const textImageKey = (storyId: string, imageId: string): string =>
  `stories/${storyId.toLowerCase()}/text/${imageId}`;

/** Where the API serves a picture of a story's text: this is what the text holds. `id` is the story's own ID. */
export const textImageAddress = (id: string, imageId: string): string =>
  `/stories/${id}/text-images/${imageId}`;

/** A picture a text shows: which file it is, the address the text has for it and what it says in words. */
export interface TextImage {
  id: string;
  address: string;
  alt: string;
}

/**
 * The pictures of this story that a text shows, once each, in the order they appear. A picture from anywhere else (another
 * website, another story) is not one of them, so it is never published.
 */
export function textImagesIn(html: string, storyId: string): TextImage[] {
  const prefix = textImageAddress(storyId, '');
  const found = new Map<string, TextImage>();
  sanitizeHtml(html, {
    allowedTags: ['img'],
    allowedAttributes: { img: ['src', 'alt'] },
    exclusiveFilter: ({ tag, attribs }) => {
      const address = attribs.src ?? '';
      if (tag !== 'img' || !address.startsWith(prefix)) return false;
      const id = address.slice(prefix.length);
      if (TEXT_IMAGE_ID.test(id) && !found.has(id)) {
        found.set(id, { id, address, alt: attribs.alt ?? '' });
      }
      return false;
    },
  });
  return [...found.values()];
}
