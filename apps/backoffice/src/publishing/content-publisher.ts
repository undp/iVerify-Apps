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
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = 'PublishingError';
  }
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
  ): Promise<PublishedItem>;

  /**
   * Takes the item off the public site without destroying it, so that publishing the story again
   * brings the same item back. Taking off something that is already gone is not an error.
   */
  abstract unpublish(reference: string, reason: string): Promise<void>;
}
