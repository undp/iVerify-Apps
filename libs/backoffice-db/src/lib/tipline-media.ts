/**
 * Files people send to a tipline are kept in the backoffice's bucket by triage, and shown to staff by the backoffice
 * at `GET /tipline/media/:id`. Both sides must name them the same way, so the names are made here.
 */

/** The address of a file someone sent, as it is kept with an intake. */
export const mediaAddress = (messageId: string): string =>
  `/tipline/media/${encodeURIComponent(messageId)}`;

/** The key of that file in the bucket, under the deployment's S3_KEY_PREFIX. */
export const mediaKey = (messageId: string): string =>
  `tipline/${messageId.replace(/[^A-Za-z0-9._=-]/g, '_')}`;

/** What a `mediaAddress` looks like, for checking the attachments of an intake. */
export const TIPLINE_MEDIA_ADDRESS = /^\/tipline\/media\/[A-Za-z0-9._%=-]+$/;

/** Files bigger than this are not kept (WhatsApp itself allows up to 100 MB for a document). */
export const MAX_MEDIA_BYTES = 16 * 1024 * 1024;
