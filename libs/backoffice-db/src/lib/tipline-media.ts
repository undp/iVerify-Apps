/**
 * Files people send to a tipline are kept in the backoffice's bucket by triage, and shown to staff by the backoffice
 * at `GET /tipline/media/:id`. Both sides must name them the same way, so the names are made here.
 */

/**
 * The address of a file someone sent, as it is kept with an intake. The kind of file (`image`, `audio`, `video`,
 * `document`, `sticker`), when it is known, goes after the address as `?kind=`: an intake keeps nothing else about the
 * file, and the lists use it to say what came in when there is no text. The route that serves the file ignores it.
 */
export const mediaAddress = (messageId: string, kind?: string): string =>
  `/tipline/media/${encodeURIComponent(messageId)}${
    kind && MEDIA_KIND.test(kind) ? `?kind=${kind}` : ''
  }`;

const MEDIA_KIND = /^[a-z]{3,12}$/;

/** The message id inside a `mediaAddress`, or null when the address is not one (a file on the web, say). */
export const mediaIdOf = (address: string): string | null => {
  const found = /^\/tipline\/media\/([^?]+)/.exec(address);
  if (!found) return null;
  try {
    return decodeURIComponent(found[1]);
  } catch {
    return null;
  }
};

/** The key of that file in the bucket, under the deployment's S3_KEY_PREFIX. */
export const mediaKey = (messageId: string): string =>
  `tipline/${messageId.replace(/[^A-Za-z0-9._=-]/g, '_')}`;

/** What a `mediaAddress` looks like, for checking the attachments of an intake. */
export const TIPLINE_MEDIA_ADDRESS =
  /^\/tipline\/media\/[A-Za-z0-9._%=-]+(\?kind=[a-z]{3,12})?$/;

/** Files bigger than this are not kept (WhatsApp itself allows up to 100 MB for a document). */
export const MAX_MEDIA_BYTES = 16 * 1024 * 1024;
