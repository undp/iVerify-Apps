import DOMPurify from 'dompurify';

/** The tags the rich-text editor writes, and a few more the website's pages can show; nothing else gets through. */
const ALLOWED_TAGS = [
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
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
  'a',
];

/**
 * Text written in the rich-text editor, cleaned for showing: it comes from the API, and what is stored there is not
 * trusted, so only the tags above and the address of a link are kept (and only an http, https or mailto one).
 */
export const cleanRichHtml = (html: string): string =>
  DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR: ['href'],
    ALLOWED_URI_REGEXP: /^(?:https?:|mailto:)/i,
  });

/** Whether a text written in the editor has nothing in it: it is empty, or only an empty paragraph, line breaks and spaces. */
export const isBlankRichText = (html: string | null | undefined): boolean =>
  !(html ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(
      /&nbsp;|&ensp;|&emsp;|&#160;|&#xa0;|[\u00a0\u2002\u2003\u200b]/gi,
      ' ',
    )
    .trim();

/** The words of a text written in the editor, with a space where a tag was. */
export const plainText = (html: string): string =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
