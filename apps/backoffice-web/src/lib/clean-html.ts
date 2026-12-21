import DOMPurify from 'dompurify';
import { TEXT_IMAGE_ADDRESS } from './text-images';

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

/** The addresses kept: a web or mail link, and a picture the API keeps for the text of a report. */
const KEPT_ADDRESS =
  /^(?:https?:|mailto:|\/stories\/[\w-]+\/text-images\/[a-f0-9]{32}$)/i;

/**
 * Text written in the rich-text editor, cleaned for showing: it comes from the API, and what is stored there is not
 * trusted, so only the tags above and the address of a link are kept (and only an http, https or mailto one). Of pictures,
 * only those the API keeps for the text stay. Their addresses need the sign-in, so `pictures` gives the local address of
 * each; one that is not there yet is left without an address and shows its words.
 */
export function cleanRichHtml(
  html: string,
  pictures: Record<string, string> = {},
): string {
  const cleaned = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [...ALLOWED_TAGS, 'img'],
    ALLOWED_ATTR: ['href', 'src', 'alt'],
    ALLOWED_URI_REGEXP: KEPT_ADDRESS,
    RETURN_DOM_FRAGMENT: true,
  });
  // The sanitizer gives nothing when it cannot run: then nothing is shown, rather than the text as it came
  if (!cleaned) return '';
  // Done before the pieces are anywhere a browser would load them from
  for (const picture of cleaned.querySelectorAll('img')) {
    const address = picture.getAttribute('src') ?? '';
    if (!TEXT_IMAGE_ADDRESS.test(address)) picture.remove();
    else if (pictures[address]) picture.setAttribute('src', pictures[address]);
    else picture.removeAttribute('src');
  }
  for (const link of cleaned.querySelectorAll('a[href^="/"]')) {
    link.removeAttribute('href');
  }
  const box = cleaned.ownerDocument.createElement('div');
  box.append(cleaned);
  return box.innerHTML;
}

/** Whether a text written in the editor has nothing in it: it is empty, or only an empty paragraph, line breaks and spaces. */
export const isBlankRichText = (html: string | null | undefined): boolean =>
  !(html ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(
      /&nbsp;|&ensp;|&emsp;|&#160;|&#xa0;|[\u00a0\u2002\u2003\u200b]/gi,
      ' ',
    )
    .trim();

/**
 * What a text written in the editor says, as plain text for a place that cannot show HTML (a picture of the text, say):
 * the characters the editor writes as entities (&amp;, &nbsp;) are the characters themselves, tags like <strong> leave no
 * gap in the middle of a word, and each paragraph, list item and line break starts a new line.
 */
export function richTextToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  // What is not text at all
  for (const element of doc.querySelectorAll(
    'script, style, template, noscript',
  )) {
    element.remove();
  }
  for (const br of doc.body.querySelectorAll('br')) br.replaceWith('\n');
  for (const block of doc.body.querySelectorAll(
    'p, li, div, h1, h2, h3, h4, h5, h6, blockquote, tr',
  )) {
    block.append('\n');
  }
  return (doc.body.textContent ?? '')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

/**
 * The words of a text written in the editor on one line: the characters the editor writes as entities (&amp;) are the
 * characters themselves, a tag inside a word leaves no gap, and each paragraph, list item and line break is a space.
 */
export const plainText = (html: string): string =>
  richTextToText(html).replace(/\s+/g, ' ');
