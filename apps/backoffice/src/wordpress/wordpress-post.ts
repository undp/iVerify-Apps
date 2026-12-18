import {
  PublishableEvidenceFile,
  PublishableStory,
} from '../publishing/content-publisher';
import { plainStoryText, renderStoryText } from './story-text';

/**
 * The custom field that holds the story's ID. The bridge fills it on every publish and looks for it
 * first, so a post is found again by it. This field has to exist on the WordPress side (a text field,
 * readable and writable through the REST `fields`, and searchable as post meta like `check_id` is).
 */
export const STORY_ID_FIELD = 'story_id';

/**
 * The field that held the number Meedan Check gave an item, on posts made by the Meedan-era
 * publishing. It is searched to find the post of a story that was imported, and written, with the
 * same number, only for a story that has one.
 */
export const LEGACY_ID_FIELD = 'check_id';

/** What the bridge needs to know besides the story to build a post. */
export interface PostContext {
  /** The WordPress user the post is authored by */
  authorId: number;
  /** The WordPress category carrying the verdict, if the story has a verdict */
  verdictCategoryId: number | null;
  tagIds: number[];
  /** The media item (in the WordPress library) that is the post's picture, if it has one */
  mediaId: number | null;
  /** The address on the site of each reference's file, by the reference's ID; a file with none is left out of the page */
  evidenceMedia?: Record<string, string>;
  /** The address on the site of each picture of the justification, by the address the text has for it */
  textImages?: Record<string, string>;
}

/**
 * The post as the site's theme expects it: the fact-check lives in custom fields, the verdict is the
 * post's category, and the topic is a field of its own. This is the one place that knows that shape.
 */
export interface WordPressPostBody {
  format: 'standard';
  status: 'publish';
  comment_status: 'open';
  author: number;
  title: string;
  categories: number[];
  tags: number[];
  /** Left out for a post with no picture */
  featured_media?: number;
  fields: {
    /** The story ID (see STORY_ID_FIELD) */
    story_id: string;
    /** The number Meedan Check gave the story: present only for a story that has one (see LEGACY_ID_FIELD) */
    check_id?: string;
    factchecking_status: string;
    claim: string;
    subtitle: string;
    rating_justification: string;
    evidence_and_references: string;
    /** The theme can mark hate speech; the back office does not track it, so it is never set */
    toxic: 0;
    /** The topic category as text */
    category: string;
  };
}

/**
 * A story's text as the HTML the theme prints: the editor's HTML is cleaned down to the tags the editor can write, and a
 * text written as Markdown is rendered (raw HTML in Markdown is escaped, never passed through).
 */
const html = renderStoryText;

const escapeAttribute = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** What shows one file on the page. The name (`label`) is already escaped. */
function fileElement(
  kind: PublishableEvidenceFile['kind'],
  source: string,
  label: string,
): string {
  switch (kind) {
    case 'video':
      return `<video controls preload="metadata" src="${source}" aria-label="${label}"></video>`;
    case 'audio':
      return `<audio controls preload="metadata" src="${source}" aria-label="${label}"></audio>`;
    case 'document':
      // The words are the page's own, which are in English like "Media" and "Source" beside them
      return `<a class="evidence-document-link" href="${source}" target="_blank" rel="noopener noreferrer" aria-label="Open the PDF: ${label}">Open the PDF</a>`;
    default:
      return `<img src="${source}" alt="${label}" loading="lazy">`;
  }
}

/**
 * The files of the references as the HTML that goes after the evidence text: each one with the number of its reference,
 * its title and its source link, an image as a picture, a video or a recording with a player and a PDF as a link. The
 * addresses are those the site gave the files, and the text is escaped, so nothing a person wrote can become markup.
 */
export function evidenceFilesHtml(
  files: PublishableEvidenceFile[],
  media: Record<string, string>,
): string {
  return files
    .filter((file) => media[file.id])
    .map((file) => {
      const source = escapeAttribute(media[file.id]);
      const label = `[${file.number}] ${file.title}`;
      const element = fileElement(file.kind, source, escapeAttribute(label));
      const caption = [
        `<strong>[${file.number}]</strong> ${escapeAttribute(file.title)}`,
        file.link
          ? `<a href="${escapeAttribute(file.link)}" target="_blank" rel="noopener noreferrer">${escapeAttribute(file.link)}</a>`
          : '',
      ]
        .filter(Boolean)
        .join(' — ');
      return `<figure class="evidence-file evidence-${file.kind}">${element}<figcaption>${caption}</figcaption></figure>`;
    })
    .join('');
}

export function buildPost(
  story: PublishableStory,
  context: PostContext,
): WordPressPostBody {
  return {
    format: 'standard',
    status: 'publish',
    comment_status: 'open',
    author: context.authorId,
    title: story.title,
    categories:
      context.verdictCategoryId === null ? [] : [context.verdictCategoryId],
    tags: context.tagIds,
    ...(context.mediaId === null ? {} : { featured_media: context.mediaId }),
    fields: {
      story_id: story.storyId,
      ...(story.legacyId === null ? {} : { [LEGACY_ID_FIELD]: story.legacyId }),
      factchecking_status: story.verdict ?? '',
      claim: plainStoryText(story.claim),
      // The theme prints the summary inside a heading and on the cards, so it goes as plain words
      subtitle: plainStoryText(story.subtitle),
      rating_justification: html(story.ratingJustification, context.textImages),
      // The text is cleaned of pictures on purpose; the files of the references come after it, as the story has them
      evidence_and_references:
        html(story.evidenceAndReferences) +
        evidenceFilesHtml(story.evidenceFiles, context.evidenceMedia ?? {}),
      toxic: 0,
      category: story.category ?? '',
    },
  };
}

/** The bridge's handle on a published story: the WordPress post. */
export interface PostReference {
  /** Not there yet when only the files were sent before a publication failed (the post is made after them) */
  postId?: number;
  /** The media item made for the picture, and which picture it was, so an unchanged one is not sent again */
  mediaId?: number;
  imageHash?: string;
  /** The files of the references that were sent, by the reference's ID, so an unchanged one is not sent again */
  evidence?: Record<string, { mediaId: number; hash: string; url: string }>;
  /** The pictures of the justification that were sent, by the picture's ID */
  textImages?: Record<string, { mediaId: number; url: string }>;
}

export const writeReference = (reference: PostReference): string =>
  JSON.stringify(reference);

/** Reads a reference back; anything that is not one gives null rather than an error. */
export function readReference(text: string | null): PostReference | null {
  if (!text) return null;
  try {
    const value = JSON.parse(text) as Partial<PostReference>;
    // The files sent so far are worth keeping also before there is a post
    const hasFiles = !!(
      value.mediaId ||
      Object.keys(value.evidence ?? {}).length ||
      Object.keys(value.textImages ?? {}).length
    );
    return Number.isInteger(value.postId) || hasFiles
      ? (value as PostReference)
      : null;
  } catch {
    return null;
  }
}
