import { BadRequestException } from '@nestjs/common';

import {
  EVIDENCE_KINDS,
  type EvidenceFile,
  type EvidenceItem,
  type EvidenceKind,
} from '@iverify/backoffice-db';

// The shape lives with the entity that stores it
export { EVIDENCE_KINDS };
export type { EvidenceFile, EvidenceItem, EvidenceKind };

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
  /** A recording (MP3, M4A, OGG, WAV) */
  audio: 50 * MEGABYTE,
  /** A PDF */
  document: 25 * MEGABYTE,
};

/** What a kept file is: it decides how big it may be and how it is shown. */
export type EvidenceFileKind = 'image' | 'video' | 'audio' | 'document';

/** Other names browsers and systems give the same types of file */
const TYPE_ALIASES: Record<string, string> = {
  'audio/mp3': 'audio/mpeg',
  'audio/m4a': 'audio/mp4',
  'audio/x-m4a': 'audio/mp4',
  'application/ogg': 'audio/ogg',
  'audio/wave': 'audio/wav',
  'audio/x-wav': 'audio/wav',
  'audio/vnd.wave': 'audio/wav',
};

/** The type a file is kept under: one name for each, so the players and the website are told the same thing. */
export function evidenceMimeType(mimeType: string): string {
  const type = mimeType.trim().toLowerCase();
  return TYPE_ALIASES[type] ?? type;
}

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const WEB_ADDRESS = /^https?:\/\/\S+$/i;

/** The kind of a file that can be kept, or null when it cannot be. */
export function evidenceFileKind(mimeType: string): EvidenceFileKind | null {
  const type = evidenceMimeType(mimeType);
  if (/^image\/(jpeg|png|webp)$/.test(type)) return 'image';
  if (/^video\/(mp4|quicktime|webm)$/.test(type)) return 'video';
  if (/^audio\/(mpeg|mp4|ogg|wav)$/.test(type)) return 'audio';
  return type === 'application/pdf' ? 'document' : null;
}

/** How big a file of this type may be, or null when it cannot be kept. */
export function evidenceFileLimit(mimeType: string): number | null {
  const kind = evidenceFileKind(mimeType);
  return kind && EVIDENCE_LIMITS[kind];
}

/**
 * Whether a file that says it is a PDF starts as one. The header `%PDF-` is looked for in the first kilobyte, which is
 * where readers look for it too, so a document renamed to .pdf (a web page, a program) is not kept as a PDF.
 */
export function looksLikePdf(data: Buffer): boolean {
  return data.subarray(0, 1024).includes('%PDF-', 0, 'latin1');
}

/** The largest file of any kind: what an upload is read up to before its type is looked at */
export const LARGEST_EVIDENCE_FILE = Math.max(
  EVIDENCE_LIMITS.image,
  EVIDENCE_LIMITS.video,
  EVIDENCE_LIMITS.audio,
  EVIDENCE_LIMITS.document,
);

export const evidenceFileKey = (storyId: string, referenceId: string): string =>
  `stories/${storyId.toLowerCase()}/evidence/${referenceId}`;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
/** The clocks furthest ahead are 14 hours ahead of UTC: a date that is today somewhere is not in the future */
const FURTHEST_AHEAD_MS = 14 * 60 * 60 * 1000;
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');

/** The parts of a `YYYY-MM-DD` that is a real day (not 31 February), or null. */
function realDate(text: string): [number, number, number] | null {
  const match = ISO_DATE.exec(text);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return year >= 1000 &&
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
    ? [year, month, day]
    : null;
}

/**
 * The date of a reference as the report shows it: "14 Aug 2019". Dates typed as text before there was a date picker are
 * shown as they were written. The text is read as a plain day, so no time zone can move it.
 */
export function shownDate(observed: string): string {
  const parts = realDate(observed);
  return parts ? `${parts[2]} ${MONTHS[parts[1] - 1]} ${parts[0]}` : observed;
}

/**
 * Checks the date of a reference that is new or has been changed: a real day as `YYYY-MM-DD`, not in the future. One
 * that is as it was is kept whatever it says, so a story with a date typed as text can still be saved.
 */
function checkDate(observed: string, place: string, now: Date): void {
  if (!observed) return;
  if (!realDate(observed)) {
    throw new BadRequestException(
      `The date of ${place.toLowerCase()} must be a real date, written like 2019-08-14`,
    );
  }
  const latest = new Date(now.getTime() + FURTHEST_AHEAD_MS)
    .toISOString()
    .slice(0, 10);
  if (observed > latest) {
    throw new BadRequestException(
      `The date of ${place.toLowerCase()} cannot be in the future`,
    );
  }
}

/**
 * Checks the references a screen sent and turns them into what is kept. A reference that was there before keeps its
 * file. Every problem is a message the person can act on.
 */
export function cleanEvidence(
  input: EvidenceInput[],
  existing: EvidenceItem[],
  now: Date = new Date(),
): EvidenceItem[] {
  if (input.length > EVIDENCE_LIMITS.items) {
    throw new BadRequestException(
      `A story can have at most ${EVIDENCE_LIMITS.items} references`,
    );
  }
  const files = new Map(existing.map((item) => [item.id, item.file]));
  const dates = new Map(existing.map((item) => [item.id, item.observed]));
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
    const observed = clip(item.observed, EVIDENCE_LIMITS.observed, 'date');
    if (observed !== dates.get(item.id)?.trim()) {
      checkDate(observed, place, now);
    }
    return {
      id: item.id,
      kind: item.kind,
      title,
      observed,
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
      const kind = [KIND_LABELS[item.kind], shownDate(item.observed)]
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
