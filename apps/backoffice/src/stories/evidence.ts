import { BadRequestException } from '@nestjs/common';

export const EVIDENCE_KINDS = ['media', 'document', 'source'] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

/** A file kept for a reference (a photo or a video of the evidence). */
export interface EvidenceFile {
  name: string;
  mimeType: string;
  size: number;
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

/** What the screen sends for a reference. The file is not part of it: it is sent on its own. */
export interface EvidenceInput {
  id: string;
  kind: EvidenceKind;
  title: string;
  observed?: string | null;
  link?: string | null;
  notes?: string | null;
}

export const MEGABYTE = 1024 * 1024;
export const EVIDENCE_LIMITS = {
  items: 50,
  title: 300,
  observed: 100,
  link: 2000,
  notes: 5000,
  /** A photo (JPG, PNG, WebP) */
  image: 10 * MEGABYTE,
  /** A video (MP4, MOV, WebM) */
  video: 50 * MEGABYTE,
};

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const WEB_ADDRESS = /^https?:\/\/\S+$/i;

/** The kinds of file that can be kept, and how big each may be. */
export function evidenceFileLimit(mimeType: string): number | null {
  if (/^image\/(jpeg|png|webp)$/i.test(mimeType)) return EVIDENCE_LIMITS.image;
  if (/^video\/(mp4|quicktime|webm)$/i.test(mimeType)) {
    return EVIDENCE_LIMITS.video;
  }
  return null;
}

export const evidenceFileKey = (storyId: string, referenceId: string): string =>
  `stories/${storyId.toLowerCase()}/evidence/${referenceId}`;

/**
 * Checks the references a screen sent and turns them into what is kept. A reference that was there before keeps its
 * file. Every problem is a message the person can act on.
 */
export function cleanEvidence(
  input: EvidenceInput[],
  existing: EvidenceItem[],
): EvidenceItem[] {
  if (input.length > EVIDENCE_LIMITS.items) {
    throw new BadRequestException(
      `A story can have at most ${EVIDENCE_LIMITS.items} references`,
    );
  }
  const files = new Map(existing.map((item) => [item.id, item.file]));
  const seen = new Set<string>();
  return input.map((item, index) => {
    const place = `Reference ${index + 1}`;
    if (!ID.test(item.id)) {
      throw new BadRequestException(`${place} has no valid ID`);
    }
    if (seen.has(item.id)) {
      throw new BadRequestException(`${place} is given more than once`);
    }
    seen.add(item.id);
    if (!EVIDENCE_KINDS.includes(item.kind)) {
      throw new BadRequestException(`${place} has an unknown type`);
    }
    const title = item.title?.trim() ?? '';
    if (!title) throw new BadRequestException(`${place} needs a title`);
    const clip = (
      value: string | null | undefined,
      max: number,
      what: string,
    ) => {
      const text = value?.trim() ?? '';
      if (text.length > max) {
        throw new BadRequestException(
          `The ${what} of ${place.toLowerCase()} must be at most ${max} characters`,
        );
      }
      return text;
    };
    if (title.length > EVIDENCE_LIMITS.title) {
      throw new BadRequestException(
        `The title of ${place.toLowerCase()} must be at most ${EVIDENCE_LIMITS.title} characters`,
      );
    }
    const link = clip(item.link, EVIDENCE_LIMITS.link, 'link');
    if (link && !WEB_ADDRESS.test(link)) {
      throw new BadRequestException(
        `The link of ${place.toLowerCase()} must be a web address`,
      );
    }
    return {
      id: item.id,
      kind: item.kind,
      title,
      observed: clip(item.observed, EVIDENCE_LIMITS.observed, 'date'),
      link,
      notes: clip(item.notes, EVIDENCE_LIMITS.notes, 'notes'),
      file: files.get(item.id) ?? null,
    };
  });
}

const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const KIND_LABELS: Record<EvidenceKind, string> = {
  media: 'Media',
  document: 'Document',
  source: 'Source',
};

/**
 * The references as the numbered paragraphs the published fact-check shows under "Evidence": "[1] Title (Media, 14 Aug
 * 2019) — link — notes". This is what the website gets, so the publishing side needs no change.
 */
export function evidenceHtml(items: EvidenceItem[]): string {
  return items
    .map((item, index) => {
      const kind = [KIND_LABELS[item.kind], item.observed]
        .filter(Boolean)
        .join(', ');
      const parts = [
        `<strong>[${index + 1}]</strong> ${escapeHtml(item.title)} (${escapeHtml(kind)})`,
      ];
      if (item.link) {
        const href = escapeHtml(item.link);
        parts.push(`<a href="${href}">${href}</a>`);
      }
      if (item.notes) parts.push(escapeHtml(item.notes));
      return `<p>${parts.join(' — ')}</p>`;
    })
    .join('');
}

const unescapeHtml = (text: string): string =>
  text
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

/**
 * Stories written before references were kept one by one have their evidence as one text. This reads it back as
 * references so they can be shown, kept and cited: each paragraph becomes one (its title, its first link, the rest as
 * notes), and a text without paragraphs becomes a single one. It is only read, not saved, until the story is saved.
 */
export function legacyEvidence(text: string): EvidenceItem[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const blocks = [...trimmed.matchAll(/<p>([\s\S]*?)<\/p>/gi)].map(
    (match) => match[1],
  );
  const pieces = blocks.length ? blocks : [trimmed];
  return pieces
    .map((block, index) => {
      const link = /href="(https?:\/\/[^"]+)"/i.exec(block)?.[1] ?? '';
      const plain = unescapeHtml(block.replace(/<[^>]*>/g, ' '))
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/^\[\d{1,3}\]\s*/, '');
      const [first, ...rest] = plain.split(' — ');
      const title = (first || plain).replace(/\s*\([^)]*\)\s*$/, '').trim();
      const notes = rest.filter((part) => part !== link).join(' — ');
      return {
        id: `legacy-${index + 1}`,
        kind: 'source' as EvidenceKind,
        title: (title || plain).slice(0, EVIDENCE_LIMITS.title),
        observed: '',
        link: link.slice(0, EVIDENCE_LIMITS.link),
        notes: notes.slice(0, EVIDENCE_LIMITS.notes),
        file: null,
      };
    })
    .filter((item) => item.title);
}

/** The story's references: the ones kept one by one, or those read from its older evidence text. */
export function evidenceOf(story: {
  evidenceItems: EvidenceItem[] | null;
  evidenceAndReferences: string;
}): EvidenceItem[] {
  return story.evidenceItems ?? legacyEvidence(story.evidenceAndReferences);
}
