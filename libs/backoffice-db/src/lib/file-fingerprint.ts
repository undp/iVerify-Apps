import { createHash } from 'node:crypto';
import type { Readable } from 'node:stream';

/**
 * The fingerprint of a file's content: the same file sent twice has the same one, and any change to it makes a different
 * one. Triage takes it when it keeps a file and the back office takes it for older files, so both must make it here.
 */
export const fileFingerprint = (data: Buffer): string =>
  createHash('sha256').update(data).digest('hex');

/** The same fingerprint, made while the file is read (for a file too large to keep whole in memory). */
export const fileFingerprintOfStream = async (
  stream: Readable,
): Promise<string> => {
  const hash = createHash('sha256');
  for await (const chunk of stream) hash.update(chunk as Buffer);
  return hash.digest('hex');
};

/** What a fingerprint looks like; an empty text stands for a file whose fingerprint is not known. */
export const FILE_FINGERPRINT = /^[0-9a-f]{64}$/;
