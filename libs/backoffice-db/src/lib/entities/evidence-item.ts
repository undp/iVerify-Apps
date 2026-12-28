/** The shape of the evidence references kept in a story's `evidenceItems` column. The rules for them are in the backoffice. */

export const EVIDENCE_KINDS = ['media', 'document', 'source'] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

/** A file kept for a reference (a photo or a video of the evidence). */
export interface EvidenceFile {
  name: string;
  mimeType: string;
  size: number;
  /** SHA-256 of the contents, to tell a replaced file from the same one; files kept before it was added have none */
  hash?: string;
}

/** One reference of a story: what it is, where it is, and how it bears on the claim. The justification cites it as [n]. */
export interface EvidenceItem {
  id: string;
  kind: EvidenceKind;
  title: string;
  /** When it was observed or published, as the fact-checker wrote it ("14 Aug 2019") */
  observed: string;
  link: string;
  notes: string;
  file: EvidenceFile | null;
}
