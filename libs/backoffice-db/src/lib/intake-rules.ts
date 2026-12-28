import { FILE_FINGERPRINT } from './file-fingerprint';
import { TIPLINE_MEDIA_ADDRESS } from './tipline-media';
import { normaliseUrl } from './url-normaliser';

export const INTAKE_LIMITS = {
  channel: 30,
  url: 2000,
  description: 20000,
  title: 300,
  email: 320,
  externalReference: 200,
  attachments: 20,
  rejectionReason: 1000,
};

/** A channel name: lower case letters, digits, hyphens and underscores, so new channels need no code change. */
export const CHANNEL_PATTERN = /^[a-z][a-z0-9_-]{1,29}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** A little slack for clocks that differ between the sender and this server */
const FUTURE_TOLERANCE_MS = 24 * 60 * 60 * 1000;

/**
 * INTAKE-2026-0001: the year and the number counted within it, at least four digits. The digits only
 * set a minimum width, so the 10,000th intake of a year is INTAKE-2026-10000 and there is no limit.
 */
export const formatIntakeId = (year: number, number: number): string =>
  `INTAKE-${year}-${String(number).padStart(4, '0')}`;

/** One submission, from whichever channel it came through. */
export interface IntakeRequest {
  /** Lower case name of where it came from, such as `website`, `radio` or `whatsapp` */
  channel: string;
  url?: string | null;
  content?: string | null;
  title?: string | null;
  email?: string | null;
  /** Web addresses, or the `mediaAddress` of a file a tipline kept */
  attachmentUrls?: string[] | null;
  /** The `fileFingerprint` of each attachment, in the same order; an empty text for a file that has none */
  attachmentHashes?: string[] | null;
  /** Makes a retry give back the intake that already exists instead of making a second one */
  externalReference?: string | null;
  receivedAt?: Date | null;
}

/** A submission that cannot be recorded as it is; the message says why. */
export class IntakeValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IntakeValidationError';
  }
}

/** The columns of a new intake, checked and tidied. */
export interface IntakeFields {
  channel: string;
  url: string | null;
  normalisedUrl: string | null;
  description: string;
  title: string | null;
  attachmentUrls: string[];
  attachmentHashes: string[];
  senderEmail: string | null;
  externalReference: string | null;
  receivedAt: Date;
}

const isWebAddress = (text: string): boolean => {
  try {
    const { protocol } = new URL(text);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
};

const trimmed = (value: string | null | undefined): string | null =>
  value?.trim() || null;

/** Checks a submission and gives the columns to store, or throws an `IntakeValidationError`. */
export function validateIntake(
  request: IntakeRequest,
  now: number = Date.now(),
): IntakeFields {
  const channel = request.channel?.trim().toLowerCase();
  if (!channel || !CHANNEL_PATTERN.test(channel)) {
    throw new IntakeValidationError(
      'The channel must be 2 to 30 characters: lower case letters, digits, hyphens and underscores, starting with a letter',
    );
  }

  const url = trimmed(request.url);
  if (url && (url.length > INTAKE_LIMITS.url || !normaliseUrl(url))) {
    throw new IntakeValidationError('The url must be a web address');
  }
  const description = request.content?.trim() ?? '';
  if (description.length > INTAKE_LIMITS.description) {
    throw new IntakeValidationError(
      `The content must be at most ${INTAKE_LIMITS.description} characters`,
    );
  }
  const attachmentUrls = (request.attachmentUrls ?? []).map((address) =>
    address.trim(),
  );
  if (attachmentUrls.length > INTAKE_LIMITS.attachments) {
    throw new IntakeValidationError(
      `At most ${INTAKE_LIMITS.attachments} attachments are accepted`,
    );
  }
  for (const address of attachmentUrls) {
    if (
      address.length > INTAKE_LIMITS.url ||
      !(isWebAddress(address) || TIPLINE_MEDIA_ADDRESS.test(address))
    ) {
      throw new IntakeValidationError(
        'Every attachment must be given as a web address',
      );
    }
  }
  const given = request.attachmentHashes ?? [];
  if (given.length && given.length !== attachmentUrls.length) {
    throw new IntakeValidationError(
      'Give one file fingerprint for each attachment',
    );
  }
  if (given.some((hash) => hash && !FILE_FINGERPRINT.test(hash))) {
    throw new IntakeValidationError(
      'A file fingerprint must be 64 lower case hexadecimal digits, or empty',
    );
  }
  // Always one for each attachment, so the two lists line up
  const attachmentHashes = attachmentUrls.map((_, index) => given[index] ?? '');
  if (!url && !description && !attachmentUrls.length) {
    throw new IntakeValidationError(
      'Send at least a url, some content or an attachment',
    );
  }

  const title = trimmed(request.title);
  if (title && title.length > INTAKE_LIMITS.title) {
    throw new IntakeValidationError(
      `The title must be at most ${INTAKE_LIMITS.title} characters`,
    );
  }
  const email = trimmed(request.email)?.toLowerCase() ?? null;
  // The sender may have mistyped it; an unusable address is dropped rather than failing the intake
  const senderEmail =
    email && email.length <= INTAKE_LIMITS.email && EMAIL_PATTERN.test(email)
      ? email
      : null;
  const externalReference = trimmed(request.externalReference);
  if (
    externalReference &&
    externalReference.length > INTAKE_LIMITS.externalReference
  ) {
    throw new IntakeValidationError(
      `The external reference must be at most ${INTAKE_LIMITS.externalReference} characters`,
    );
  }

  if (request.receivedAt && Number.isNaN(request.receivedAt.getTime())) {
    throw new IntakeValidationError('The received time is not a valid date');
  }
  // A time in the future (beyond clock differences) cannot be right, so the arrival time is used
  const receivedAt =
    request.receivedAt &&
    request.receivedAt.getTime() <= now + FUTURE_TOLERANCE_MS
      ? request.receivedAt
      : new Date(now);

  return {
    channel,
    url,
    normalisedUrl: normaliseUrl(url),
    description,
    title,
    attachmentUrls,
    attachmentHashes,
    senderEmail,
    externalReference,
    receivedAt,
  };
}
