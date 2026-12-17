import type { EvidenceFileKind } from '../stories/evidence';

/**
 * What the publishing side knows about a story: the fields that make up a published fact-check, as
 * plain data. It does not know what the site is, how a post is built there, or how to talk to it. A
 * bridge (today the WordPress one) takes these fields and does all of that.
 *
 * Texts are Markdown. Names (verdict, category) are in `language`, the language the site is
 * published in.
 */
export interface PublishableImage {
  data: Buffer;
  /** image/png, image/jpeg or image/webp */
  mimeType: string;
  /** A name for the file, such as story-2026-001.jpg */
  fileName: string;
  /** Tells two images apart without comparing bytes: the same hash is the same image */
  hash: string;
  /** What the picture shows, in words, for people who cannot see it; empty when nobody wrote it */
  altText: string;
}

/** A file kept with a reference of the story, to be shown under the evidence on the site. */
export interface PublishableEvidenceFile {
  /** The reference's number in the story's list, as the evidence text cites it ([1], [2]) */
  number: number;
  /** The reference's ID, which stays the same when the list is reordered */
  id: string;
  title: string;
  /** The web address of the source the reference points to; empty when there is none */
  link: string;
  kind: EvidenceFileKind;
  mimeType: string;
  /** Tells two files apart without reading them: the same hash is the same file */
  hash: string;
  /** A name for the file on the site, such as story-2026-001-evidence-2.mp4; it never carries the original name */
  fileName: string;
  /** Reads the file. Called only for a file that has to be sent, so a large video is not read for nothing */
  load: () => Promise<Buffer>;
}

/** A picture placed in the justification, to be shown where the text has it. */
export interface PublishableTextImage {
  /** Names the file: the same picture keeps the same ID */
  id: string;
  /** The address the text has for it, to be replaced by the one the site gives */
  address: string;
  /** What it shows, in words */
  alt: string;
  /** Reads the picture, with the name it is given on the site. Only a picture that has to be sent is read. */
  load(): Promise<{ data: Buffer; mimeType: string; fileName: string }>;
}

export interface PublishableStory {
  /**
   * The readable ID, such as STORY-2026-001. It is unique and never changes, so it is also what a
   * bridge can use to recognise its own earlier item again.
   */
  storyId: string;
  /**
   * An ID the story had before it was in this system (it was imported), as text, or null. A bridge
   * can use it to find an item that an earlier system published for the same story.
   */
  legacyId: string | null;
  language: string;
  title: string;
  subtitle: string;
  claim: string;
  ratingJustification: string;
  evidenceAndReferences: string;
  tags: string[];
  /** The verdict's name in `language`, if the story has one */
  verdict: string | null;
  /** The category's name in `language`, if the story has one */
  category: string | null;
  /** The story's picture, or the default thumbnail when it has none; null when no pictures can be kept */
  image: PublishableImage | null;
  /** The files of its references, in the order of the references; empty when there are none */
  evidenceFiles: PublishableEvidenceFile[];
  /** The pictures placed in the justification; empty when there are none */
  textImages: PublishableTextImage[];
}

/** What the site gave back for a published story. */
export interface PublishedItem {
  /**
   * The bridge's own handle on the published item, kept by the publishing side and handed back to
   * the bridge on the next publish or unpublish. The publishing side never looks inside it.
   */
  reference: string;
  /** Where the item can be seen, if the site says */
  url: string | null;
}

/**
 * A publication failed. `retryable` says whether trying again can help (the site was unreachable or
 * busy) or not (it refused the request, so someone has to fix something first).
 */
export class PublishingError extends Error {
  /**
   * The bridge's handle as far as it got before this failed (the files already sent, say), so that the next attempt does
   * not send them again. The publishing side keeps it in place of the reference it had.
   */
  reference?: string;

  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = 'PublishingError';
  }
}

/** What a bridge can tell the publishing side while it works. */
export interface PublishProgress {
  /**
   * Called before each file is sent and after it was sent, so that a publication that is slow but going on is not taken
   * for one that is stuck. A failure here never stops the publication.
   */
  alive?: () => Promise<void> | void;
}

/**
 * The bridge to the public site. The publishing side depends on this and nothing else about the
 * site; the bridge hides the mapping to the site's own model and the conversation with its API.
 */
export abstract class ContentPublisher {
  /** Whether the bridge has what it needs (address, credentials) to publish */
  abstract isConfigured(): boolean;

  /**
   * Makes the story public, or brings the public item up to date with the story. Called again after
   * a failure or a crash, so it must not create a second item: `previous` is the reference from the
   * last time, and a bridge that cannot tell must find its earlier item itself.
   */
  abstract publish(
    story: PublishableStory,
    previous: string | null,
    progress?: PublishProgress,
  ): Promise<PublishedItem>;

  /**
   * Takes the item off the public site without destroying it, so that publishing the story again
   * brings the same item back. Taking off something that is already gone is not an error.
   */
  abstract unpublish(reference: string, reason: string): Promise<void>;
}
