import { Injectable, Logger } from '@nestjs/common';
import {
  ContentPublisher,
  PublishableStory,
  PublishedItem,
  PublishingError,
  PublishProgress,
} from '../publishing/content-publisher';
import {
  WordPressClient,
  WordPressError,
  WpPost,
  WpTerm,
} from './wordpress.client';
import { decodeEntities } from './entities';
import {
  buildPost,
  LEGACY_ID_FIELD,
  PostReference,
  STORY_ID_FIELD,
  readReference,
  writeReference,
} from './wordpress-post';

/** Names are matched ignoring case and surrounding spaces, as the publisher always did. */
const sameName = (a: string, b: string): boolean =>
  decodeEntities(a).trim().toLowerCase() ===
  decodeEntities(b).trim().toLowerCase();

/**
 * The bridge to a WordPress site. It takes the publishing fields of a story and does everything the
 * site needs: finds or creates the verdict category and the tags, builds the post the theme expects,
 * creates or updates it (restoring it from the trash when a story is published again), and turns
 * anything WordPress says into "try again later" or "someone has to fix this".
 */
@Injectable()
export class WordPressPublisher extends ContentPublisher {
  private readonly logger = new Logger(WordPressPublisher.name);

  constructor(private readonly client: WordPressClient) {
    super();
  }

  isConfigured(): boolean {
    return this.client.isConfigured();
  }

  async publish(
    story: PublishableStory,
    previous: string | null,
    progress: PublishProgress = {},
  ): Promise<PublishedItem> {
    const known = readReference(previous);
    // What has been sent so far, kept even if this attempt fails, so that the next one starts from there
    const sentSoFar: PostReference = {
      ...(known ?? {}),
      evidence: { ...known?.evidence },
      textImages: { ...known?.textImages },
    };
    const before = JSON.stringify(sentSoFar);
    try {
      return await this.publishFrom(story, known, sentSoFar, progress);
    } catch (error) {
      // Handed back only when something was sent in this attempt: otherwise what was kept stays as it is
      const progressed = JSON.stringify(sentSoFar) !== before;
      if (error instanceof PublishingError) {
        if (progressed) error.reference = writeReference(sentSoFar);
      } else if (error instanceof WordPressError) {
        const wrapped = new PublishingError(
          error.status === null
            ? error.message
            : `WordPress refused it (${error.status}): ${error.message}`,
          error.retryable,
        );
        if (progressed) wrapped.reference = writeReference(sentSoFar);
        throw wrapped;
      }
      throw error;
    }
  }

  private async publishFrom(
    story: PublishableStory,
    known: PostReference | null,
    sentSoFar: PostReference,
    progress: PublishProgress,
  ): Promise<PublishedItem> {
    return this.guarded(async () => {
      const alive = async () => {
        try {
          await progress.alive?.();
        } catch {
          // knowing that it is alive is a nicety
        }
      };
      const author = await this.client.currentUser();
      await alive();
      const mediaId = await this.mediaId(story, known, sentSoFar, alive);
      const evidence = await this.evidenceMedia(story, known, sentSoFar, alive);
      const textImages = await this.textImageMedia(
        story,
        known,
        sentSoFar,
        alive,
      );
      const body = buildPost(story, {
        authorId: author.id,
        mediaId,
        evidenceMedia: Object.fromEntries(
          Object.entries(evidence).map(([id, kept]) => [id, kept.url]),
        ),
        textImages: Object.fromEntries(
          story.textImages.map(({ id, address }) => [
            address,
            textImages[id].url,
          ]),
        ),
        verdictCategoryId: story.verdict
          ? await this.categoryId(story.verdict)
          : null,
        tagIds: await this.tagIds(story.tags),
      });

      const post = await this.write(known?.postId ?? null, story, body);
      this.logger.log(`${story.storyId} is post ${post.id} on WordPress`);
      return {
        reference: writeReference({
          postId: post.id,
          ...(mediaId === null || !story.image
            ? {}
            : { mediaId, imageHash: story.image.hash }),
          ...(Object.keys(evidence).length ? { evidence } : {}),
          ...(Object.keys(textImages).length ? { textImages } : {}),
        }),
        url: post.link ?? null,
      };
    });
  }

  async unpublish(reference: string, reason: string): Promise<void> {
    const known = readReference(reference);
    if (!known?.postId) {
      throw new PublishingError(
        'The story has no WordPress post to take down',
        false,
      );
    }
    await this.guarded(() => this.client.trashPost(known.postId));
    this.logger.log(`Post ${known.postId} moved to the trash: ${reason}`);
  }

  /**
   * The media item for the story's picture: the one made last time when the picture is the same,
   * otherwise a new upload. A story with no picture (there is nowhere to keep pictures) has none.
   */
  private async mediaId(
    story: PublishableStory,
    known: PostReference | null,
    sentSoFar: PostReference,
    alive: () => Promise<void>,
  ): Promise<number | null> {
    const { image } = story;
    if (!image) return null;
    if (known?.mediaId && known.imageHash === image.hash) {
      return known.mediaId;
    }
    await alive();
    const { id } = await this.client.uploadMedia(
      image.data,
      image.fileName,
      image.mimeType,
    );
    sentSoFar.mediaId = id;
    sentSoFar.imageHash = image.hash;
    await alive();
    if (image.altText) {
      // The description is a nicety: a site that refuses it still gets the story
      await this.client
        .setMediaAltText(id, image.altText)
        .catch((error: Error) =>
          this.logger.warn(
            `${story.storyId}: the picture's description was not set: ${error.message}`,
          ),
        );
    }
    return id;
  }

  /**
   * The media items for the files of the story's references: the ones sent last time for a file that has not changed, and a
   * new upload for each new or replaced file. The file is read only when it has to be sent. When the site refuses a file the
   * publication fails and the message names the reference, so it is clear which file to look at.
   */
  private async evidenceMedia(
    story: PublishableStory,
    known: PostReference | null,
    sentSoFar: PostReference,
    alive: () => Promise<void>,
  ): Promise<NonNullable<PostReference['evidence']>> {
    const sent: NonNullable<PostReference['evidence']> = {};
    for (const file of story.evidenceFiles) {
      const before = known?.evidence?.[file.id];
      if (before && before.hash === file.hash) {
        sent[file.id] = before;
        continue;
      }
      const place = `reference [${file.number}] (${file.title})`;
      try {
        await alive();
        const upload = await this.client.uploadMedia(
          await file.load(),
          file.fileName,
          file.mimeType,
        );
        const url =
          upload.source_url ?? (await this.client.mediaAddress(upload.id));
        if (!url) {
          throw new PublishingError(
            `WordPress took the file of ${place} but gave no address for it`,
            false,
          );
        }
        // The title is what the file shows in words, for people who cannot see it; a site that refuses it still gets the file
        await this.client
          .setMediaAltText(upload.id, file.title)
          .catch((error: Error) =>
            this.logger.warn(
              `${story.storyId}: the description of the file of ${place} was not set: ${error.message}`,
            ),
          );
        sent[file.id] = { mediaId: upload.id, hash: file.hash, url };
        // Remembered at once: if a later file fails, this one is not sent again
        sentSoFar.evidence = {
          ...sentSoFar.evidence,
          [file.id]: sent[file.id],
        };
        await alive();
      } catch (error) {
        if (error instanceof WordPressError) {
          throw new PublishingError(
            error.status === null
              ? `The file of ${place} could not be sent: ${error.message}`
              : `WordPress refused the file of ${place} (${error.status}): ${error.message}`,
            error.retryable,
          );
        }
        throw error;
      }
    }
    return sent;
  }

  /**
   * The media items for the pictures of the justification: the ones sent before, and a new upload for each new picture. A
   * picture is named by its content, so one with an ID that was sent has not changed.
   */
  private async textImageMedia(
    story: PublishableStory,
    known: PostReference | null,
    sentSoFar: PostReference,
    alive: () => Promise<void>,
  ): Promise<NonNullable<PostReference['textImages']>> {
    const sent: NonNullable<PostReference['textImages']> = {};
    for (const [index, image] of story.textImages.entries()) {
      const before = known?.textImages?.[image.id];
      if (before) {
        sent[image.id] = before;
        continue;
      }
      const place = `picture ${index + 1} of the justification`;
      try {
        await alive();
        const { data, fileName, mimeType } = await image.load();
        const upload = await this.client.uploadMedia(data, fileName, mimeType);
        const url =
          upload.source_url ?? (await this.client.mediaAddress(upload.id));
        if (!url) {
          throw new PublishingError(
            `WordPress took ${place} but gave no address for it`,
            false,
          );
        }
        // The library's own description; the page has its own, so a site that refuses this still gets the picture
        await this.client
          .setMediaAltText(upload.id, image.alt)
          .catch((error: Error) =>
            this.logger.warn(
              `${story.storyId}: the description of ${place} was not set: ${error.message}`,
            ),
          );
        sent[image.id] = { mediaId: upload.id, url };
        sentSoFar.textImages = {
          ...sentSoFar.textImages,
          [image.id]: sent[image.id],
        };
        await alive();
      } catch (error) {
        if (error instanceof WordPressError) {
          throw new PublishingError(
            error.status === null
              ? `${place[0].toUpperCase()}${place.slice(1)} could not be sent: ${error.message}`
              : `WordPress refused ${place} (${error.status}): ${error.message}`,
            error.retryable,
          );
        }
        throw error;
      }
    }
    return sent;
  }

  /**
   * Updates the post if there is one and creates it otherwise. Sending the whole post every time is
   * what brings a trashed post back and refreshes all its fields.
   */
  private async write(
    postId: number | null,
    story: PublishableStory,
    body: ReturnType<typeof buildPost>,
  ): Promise<WpPost> {
    const id = postId ?? (await this.findPostId(story));
    if (id !== null) {
      try {
        return await this.client.updatePost(id, body);
      } catch (error) {
        // Deleted on the WordPress side: make a new one rather than fail for ever
        if (!(error instanceof WordPressError && error.status === 404)) {
          throw error;
        }
        this.logger.warn(
          `Post ${id} is gone from WordPress, creating it again`,
        );
      }
    }
    return this.client.createPost(body);
  }

  /**
   * Finds the post that is already there for the story, when the bridge was not told which: first by
   * the story ID, which every post this system made carries (and which also finds a post made just
   * before a connection dropped); and then, only for a story that was imported with an ID from
   * Meedan Check, by that ID, which finds the post the Meedan-era publishing made.
   */
  private async findPostId(story: PublishableStory): Promise<number | null> {
    const own = await this.client.findPostByField(
      STORY_ID_FIELD,
      story.storyId,
    );
    if (own) return own.id;
    if (story.legacyId === null) return null;
    const earlier = await this.client.findPostByField(
      LEGACY_ID_FIELD,
      story.legacyId,
    );
    if (earlier) {
      this.logger.log(
        `${story.storyId} matches the post ${earlier.id} that Meedan Check published (ID ${story.legacyId})`,
      );
    }
    return earlier?.id ?? null;
  }

  /** The verdict is a category of the post; it is created when the site does not have it yet. */
  private async categoryId(name: string): Promise<number> {
    const existing = (await this.client.listCategories()).find((c) =>
      sameName(c.name, name),
    );
    return (existing ?? (await this.client.createCategory(name))).id;
  }

  private async tagIds(names: string[]): Promise<number[]> {
    const ids: number[] = [];
    for (const name of names) {
      const found: WpTerm | undefined = (
        await this.client.searchTags(name)
      ).find((tag) => sameName(tag.name, name));
      ids.push((found ?? (await this.client.createTag(name))).id);
    }
    return ids;
  }

  /** Whatever WordPress does wrong becomes a publishing error that says whether to try again. */
  private async guarded<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof WordPressError) {
        throw new PublishingError(
          error.status === null
            ? error.message
            : `WordPress refused it (${error.status}): ${error.message}`,
          error.retryable,
        );
      }
      throw error;
    }
  }
}
