import { parseDateString } from '../../lib/date-range';
import { formatDate } from '../../lib/format';

export type EvidenceKind = 'MEDIA' | 'DOCUMENT' | 'SOURCE';

/** One reference of a story, as the form holds it. The file belongs to the saved reference and is sent on its own. */
export interface EvidenceItem {
  id: string;
  kind: EvidenceKind;
  title: string;
  /** When it was observed or published: YYYY-MM-DD, or older text as it was written */
  observed: string;
  link: string;
  notes: string;
  file: {
    name: string;
    mimeType: string;
    size: number;
    url: string;
  } | null;
}

/** A new reference gets an ID of its own from the screen, so it can be cited and given a file before anyone else sees it. */
export const newReferenceId = (): string =>
  globalThis.crypto?.randomUUID?.() ??
  `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** What the API takes for the references: everything but the file. */
export const evidenceInput = (items: EvidenceItem[]) =>
  items.map(({ id, kind, title, observed, link, notes }) => ({
    id,
    kind,
    title,
    observed,
    link,
    notes,
  }));

/** Whether two lists are the same references in the same order (a file does not make them differ). */
export const sameEvidence = (a: EvidenceItem[], b: EvidenceItem[]): boolean =>
  JSON.stringify(evidenceInput(a)) === JSON.stringify(evidenceInput(b));

/** Limits of the files that can go with a reference (as the API keeps them). */
export const EVIDENCE_FILE = {
  image: 10 * 1024 * 1024,
  video: 50 * 1024 * 1024,
  audio: 50 * 1024 * 1024,
  document: 25 * 1024 * 1024,
};

export type EvidenceFileKind = keyof typeof EVIDENCE_FILE;

/** What the file chooser offers: the endings too, since not every system names these types */
export const EVIDENCE_ACCEPT =
  'image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm,audio/mpeg,audio/mp4,audio/x-m4a,audio/ogg,audio/wav,application/pdf,.mp3,.m4a,.ogg,.wav,.pdf';

/** Other names browsers and systems give the same types of file (as the API takes them) */
const TYPE_ALIASES: Record<string, string> = {
  'audio/mp3': 'audio/mpeg',
  'audio/m4a': 'audio/mp4',
  'audio/x-m4a': 'audio/mp4',
  'application/ogg': 'audio/ogg',
  'audio/wave': 'audio/wav',
  'audio/x-wav': 'audio/wav',
  'audio/vnd.wave': 'audio/wav',
};

const TYPE_BY_ENDING: Record<string, string> = {
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
  pdf: 'application/pdf',
};

/**
 * The type of a chosen file under one name. A system that gives none, or one that is not kept (`video/ogg` for an OGG
 * recording), is answered by the ending of the file's name.
 */
export function evidenceFileType(file: { type: string; name: string }): string {
  const given = file.type.toLowerCase();
  const type = TYPE_ALIASES[given] ?? given;
  if (evidenceFileKind(type)) return type;
  const ending = /\.([a-z0-9]+)$/i.exec(file.name)?.[1].toLowerCase() ?? '';
  return TYPE_BY_ENDING[ending] ?? type;
}

/** The kind of a file that can be kept, or null when it cannot be. */
export function evidenceFileKind(mimeType: string): EvidenceFileKind | null {
  const type = TYPE_ALIASES[mimeType.toLowerCase()] ?? mimeType.toLowerCase();
  if (/^image\/(jpeg|png|webp)$/.test(type)) return 'image';
  if (/^video\/(mp4|quicktime|webm)$/.test(type)) return 'video';
  if (/^audio\/(mpeg|mp4|ogg|wav)$/.test(type)) return 'audio';
  return type === 'application/pdf' ? 'document' : null;
}

/** The limit for a type of file, or null when it cannot be kept. */
export const evidenceFileLimit = (mimeType: string): number | null => {
  const kind = evidenceFileKind(mimeType);
  return kind && EVIDENCE_FILE[kind];
};

export const formatSize = (bytes: number): string =>
  bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/**
 * The date of a reference as the lists show it, such as "14 Aug 2019". A date typed as text before there was a date
 * picker is shown as written. The day is read in local time, so no time zone moves it.
 */
export const formatObserved = (observed: string, language: string): string => {
  const date = parseDateString(observed);
  return date ? formatDate(date, language) : observed;
};

/** The kinds of reference as the dialog and the lists name them (Media, Document, Source). */
export type ReferenceType = 'Media' | 'Document' | 'Source';

export const kindOf = (type: ReferenceType): EvidenceKind =>
  type.toUpperCase() as EvidenceKind;
export const typeOf = (kind: EvidenceKind): ReferenceType =>
  (kind.charAt(0) + kind.slice(1).toLowerCase()) as ReferenceType;

/** The files of the claim that this back office keeps (what people sent to the tipline), as their addresses. */
export const claimMediaOf = (
  intakes: { attachmentUrls: string[] }[],
): string[] =>
  intakes.flatMap((intake) =>
    intake.attachmentUrls.filter(
      (address) => address.startsWith('/') && !address.startsWith('//'),
    ),
  );
