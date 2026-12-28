/** One fact-check that is on the public site. */
export interface DigestItem {
  title: string;
  /** Where it can be read */
  link: string;
  /** A small picture for it, if the site has one */
  thumbnailUrl: string | null;
  publishedAt: Date;
}

/**
 * Where the digest gets its audience and its content. Today both come from the public site (its list
 * of subscribers, and the posts it published), so the bridge to the site implements this; the digest
 * itself only sends mail and does not know what the site is.
 */
export abstract class DigestSource {
  /** Whether it is set up to give both. When it is not, no digest is sent. */
  abstract isConfigured(): boolean;

  /** The email addresses to send the digest to. */
  abstract subscribers(): Promise<string[]>;

  /** What was published since the given time, newest first. */
  abstract itemsSince(since: Date): Promise<DigestItem[]>;
}
