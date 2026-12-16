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
};

/** The limit for a kind of file, or null when it cannot be kept. */
export const evidenceFileLimit = (mimeType: string): number | null =>
  /^image\/(jpeg|png|webp)$/i.test(mimeType)
    ? EVIDENCE_FILE.image
    : /^video\/(mp4|quicktime|webm)$/i.test(mimeType)
      ? EVIDENCE_FILE.video
      : null;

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
