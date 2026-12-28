import sanitizeHtml from 'sanitize-html';
import { renderMarkdown } from './markdown';

/**
 * A text starts as HTML when its first tag is one the rich-text editor writes at the top of a text: a paragraph, a
 * heading, a list, a quote or a rule. Texts written as Markdown (the ones imported from Meedan Check) start with words,
 * a `#` or a `-`, so they are not taken for HTML.
 */
const HTML_START =
  /^\s*<(p|h[1-6]|ul|ol|blockquote|pre|hr|div|table|img)(\s[^>]*)?\/?>/i;

export const looksLikeHtml = (text: string): boolean => HTML_START.test(text);

/**
 * What the editor can write, and nothing else: no scripts, no styles, no event handlers. A picture is kept only when it is
 * one of those given to be shown, under the address the site has for it.
 */
const ALLOWED_TAGS = [
  'p',
  'br',
  'strong',
  'em',
  'u',
  'del',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
  'code',
  'hr',
  'a',
];

const cleanHtml = (html: string, images: Record<string, string>): string =>
  sanitizeHtml(html, {
    allowedTags: [...ALLOWED_TAGS, 'img'],
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
      img: ['src', 'alt', 'loading', 'style'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowProtocolRelative: false,
    // A picture left without an address was not one to show
    exclusiveFilter: ({ tag, attribs }) => tag === 'img' && !attribs.src,
    // Strikethrough is <del> on the published pages, as it was with Markdown
    transformTags: {
      s: 'del',
      strike: 'del',
      b: 'strong',
      i: 'em',
      img: (tagName, attributes): sanitizeHtml.Tag => {
        const address = Object.hasOwn(images, attributes.src ?? '')
          ? images[attributes.src]
          : '';
        return {
          tagName,
          attribs: address
            ? {
                src: address,
                alt: attributes.alt ?? '',
                loading: 'lazy',
                // No wider than the text, whatever the theme says
                style: 'max-width:100%;height:auto',
              }
            : {},
        };
      },
      // Every link opens in a new window, as the published fact-checks always did
      a: (tagName, attributes) => ({
        tagName,
        attribs: {
          ...(attributes.href ? { href: attributes.href } : {}),
          target: '_blank',
          rel: 'noopener noreferrer',
        },
      }),
    },
  }).trim();

/**
 * A story's text as the HTML the theme prints: HTML from the editor is cleaned down to the tags it can write, and
 * anything else is Markdown, with any raw HTML in it shown as text. `images` gives, for each picture of the text that is
 * to be shown, the address the site has for it; every other picture is left out.
 */
export function renderStoryText(
  text: string,
  images: Record<string, string> = {},
): string {
  if (!text.trim()) return '';
  return looksLikeHtml(text) ? cleanHtml(text, images) : renderMarkdown(text);
}

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&nbsp;': ' ',
};

/**
 * A text as one line of plain words, for the places the theme prints it inside a heading or a card: HTML from the editor
 * loses its tags (a paragraph or a line break becomes a space), anything else is kept as it is.
 */
export function plainStoryText(text: string): string {
  if (!looksLikeHtml(text)) return text;
  const spaced = text.replace(
    /<\/(p|h[1-6]|li|blockquote|div)>|<br\s*\/?>/gi,
    ' ',
  );
  const stripped = sanitizeHtml(spaced, {
    allowedTags: [],
    allowedAttributes: {},
  });
  return stripped
    .replace(
      /&(amp|lt|gt|quot|#39|nbsp);/g,
      (entity) => ENTITIES[entity] ?? entity,
    )
    .replace(/\s+/g, ' ')
    .trim();
}
