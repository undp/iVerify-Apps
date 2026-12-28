import { createHash } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
  PayloadTooLargeException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/auth-user';
import { Caller } from '../common/caller';
import {
  Story,
  STORY_SETTINGS_ID,
  StoryImage,
  StorySettings,
} from '@iverify/backoffice-db';
import { StoriesService } from '../stories/stories.service';
import { ObjectStorage, StorageError } from '../storage/object-storage';
import { RemoteImageFetcher } from './remote-image';
import {
  DEFAULT_THUMBNAIL_KEY,
  deliveredThumbnail,
  storyImageKey,
} from './default-thumbnail';
import {
  extensionOf,
  hasAspectRatio,
  IMAGE_TYPES,
  inspectImage,
} from './image-info';

/** A story picture is a photo; the default thumbnail is only a fallback. */
export const MAX_STORY_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_THUMBNAIL_BYTES = 2 * 1024 * 1024;
/** Pictures larger than this are refused: a site does not need them and they are slow to handle. */
export const MAX_IMAGE_SIDE = 6000;
export const MAX_ASPECT_SIDE = 1000;

/** An image as stored, to send to a browser or to a site. */
export interface StoredImage {
  data: Buffer;
  mimeType: string;
  updatedAt: Date;
}

/** The picture a story is published with: its own, or the default thumbnail. */
export interface PublicationImage {
  data: Buffer;
  mimeType: string;
  /** A name for the file on the site, such as story-2026-001.jpg */
  fileName: string;
  /** Tells two images apart without comparing their bytes */
  hash: string;
  /** Describes the picture for people who cannot see it; empty when the story has none written */
  altText: string;
}

export interface StorySettingsView {
  aspectWidth: number;
  aspectHeight: number;
  /** Where the default thumbnail can be fetched */
  thumbnailUrl: string;
  /** Whether there is a place to keep pictures; without one no picture can be set */
  storageConfigured: boolean;
}

const ENTITY = 'story_settings';

/** Storage failing is the service being unavailable, whichever way it failed. */
const unavailable = (error: unknown): Error =>
  error instanceof StorageError
    ? new ServiceUnavailableException(error.message)
    : (error as Error);

@Injectable()
export class MediaService implements OnApplicationBootstrap {
  private readonly logger = new Logger(MediaService.name);

  constructor(
    @InjectRepository(StoryImage)
    private readonly images: Repository<StoryImage>,
    @InjectRepository(StorySettings)
    private readonly settings: Repository<StorySettings>,
    private readonly stories: StoriesService,
    private readonly storage: ObjectStorage,
    private readonly remote: RemoteImageFetcher,
    private readonly audit: AuditService,
  ) {}

  /** Makes sure there is a default thumbnail to fall back on, putting the delivered one there if not. */
  async onApplicationBootstrap(): Promise<void> {
    if (!this.storage.isConfigured()) {
      this.logger.log(
        'File storage is not set up (S3_BUCKET): pictures cannot be stored and stories are published without one',
      );
      return;
    }
    try {
      await this.ensureDefaultThumbnail();
    } catch (error) {
      this.logger.warn(
        `Could not check the default thumbnail: ${(error as Error).message}`,
      );
    }
  }

  /** Puts the delivered thumbnail in storage when the file is not there. Gives whether it did. */
  async ensureDefaultThumbnail(): Promise<boolean> {
    if (await this.storage.exists(DEFAULT_THUMBNAIL_KEY)) return false;
    await this.storage.put(
      DEFAULT_THUMBNAIL_KEY,
      deliveredThumbnail(),
      'image/png',
    );
    await this.settings.update(
      { id: STORY_SETTINGS_ID },
      { thumbnailMimeType: 'image/png', thumbnailUpdatedAt: new Date() },
    );
    this.logger.log('The delivered default thumbnail was put in storage');
    return true;
  }

  // ---------------------------------------------------------------- a story's picture

  /**
   * Puts a picture on a story. It has to be a PNG, JPEG or WebP image of at most 5 MB whose shape is
   * the configured one: the cropping is done where the picture is chosen, and the server refuses a
   * picture that was not cropped to it. The file is kept in storage under a name made from the
   * story's ID, so a new picture replaces the old one.
   */
  async setStoryImage(
    idOrStoryId: string,
    data: Buffer,
    mimeType: string,
    by: Caller,
  ): Promise<Date> {
    const story = await this.stories.forEditing(idOrStoryId, by.user);
    const settings = await this.getSettings();
    const info = this.check(
      data,
      mimeType,
      MAX_STORY_IMAGE_BYTES,
      'picture',
      settings,
    );
    this.assertStorage();
    try {
      await this.storage.put(storyImageKey(story.storyId), data, info.mimeType);
    } catch (error) {
      throw unavailable(error);
    }

    const updatedAt = new Date();
    await this.images.manager.transaction(async (manager) => {
      await manager.upsert(
        StoryImage,
        {
          storyId: story.id,
          mimeType: info.mimeType,
          width: info.width,
          height: info.height,
          updatedAt,
        },
        ['storyId'],
      );
      await manager.update(
        Story,
        { id: story.id },
        { imageUpdatedAt: updatedAt },
      );
      await this.audit.record(
        {
          by,
          action: 'story.image_changed',
          entityType: 'story',
          entityId: story.id,
          changes: {
            storyId: story.storyId,
            type: info.mimeType,
            width: info.width,
            height: info.height,
            bytes: data.length,
          },
        },
        manager,
      );
    });
    return updatedAt;
  }

  /** Takes the picture off a story, which is then published with the default thumbnail. */
  async removeStoryImage(idOrStoryId: string, by: Caller): Promise<void> {
    const story = await this.stories.forEditing(idOrStoryId, by.user);
    if (!story.imageUpdatedAt) return;
    await this.images.manager.transaction(async (manager) => {
      await manager.delete(StoryImage, { storyId: story.id });
      await manager.update(Story, { id: story.id }, { imageUpdatedAt: null });
      await this.audit.record(
        {
          by,
          action: 'story.image_removed',
          entityType: 'story',
          entityId: story.id,
          changes: { storyId: story.storyId },
        },
        manager,
      );
    });
    // The story no longer points at the file, so failing to remove it is only untidy
    try {
      await this.storage.delete(storyImageKey(story.storyId));
    } catch (error) {
      this.logger.warn(
        `${story.storyId}: the picture file was not removed from storage: ${(error as Error).message}`,
      );
    }
  }

  /** A story's own picture, for the route that serves it. */
  async getStoryImage(
    idOrStoryId: string,
    viewer?: AuthUser,
  ): Promise<StoredImage> {
    const story = await this.stories.entity(idOrStoryId, viewer);
    if (!story.imageUpdatedAt) {
      throw new NotFoundException('This story has no picture');
    }
    const file = await this.read(storyImageKey(story.storyId));
    if (!file) throw new NotFoundException('The picture file is missing');
    return { ...file, updatedAt: story.imageUpdatedAt };
  }

  /**
   * What a story is published with: its picture, or the default thumbnail when it has none. Null when
   * there is no storage, in which case the story is published without a picture.
   */
  async imageForPublication(story: Story): Promise<PublicationImage | null> {
    if (!this.storage.isConfigured()) return null;

    let file = story.imageUpdatedAt
      ? await this.storage.get(storyImageKey(story.storyId))
      : null;
    if (story.imageUpdatedAt && !file) {
      this.logger.warn(
        `${story.storyId}: its picture file is missing from storage, so the default thumbnail is used`,
      );
    }
    if (!file) {
      file = await this.storage.get(DEFAULT_THUMBNAIL_KEY);
      if (!file) {
        await this.ensureDefaultThumbnail();
        file = await this.storage.get(DEFAULT_THUMBNAIL_KEY);
      }
    }
    if (!file) return null;
    return {
      data: file.data,
      mimeType: file.mimeType,
      fileName: `${story.storyId.toLowerCase()}.${extensionOf(file.mimeType)}`,
      // The text is part of what is told apart, so a changed description is sent to the site again
      hash: createHash('sha256')
        .update(file.data)
        .update(' ')
        .update(story.imageAltText ?? '')
        .digest('hex'),
      altText: story.imageAltText ?? '',
    };
  }

  /**
   * Brings the picture of a story over from an address, for the import from another system. It does not
   * have to have the shape pictures are cropped to, since it was never cropped here. Nothing here stops
   * the story from being imported: whatever goes wrong comes back as a warning to show, and the story is
   * published with the default thumbnail. With `store` false the picture is fetched and checked but
   * not kept (a dry run). Gives the warning, or null when all went well.
   */
  async importStoryPicture(
    story: { id: string; storyId: string },
    address: string,
    by: Caller,
    store: boolean,
  ): Promise<string | null> {
    if (!this.storage.isConfigured()) {
      return 'The picture was not imported: file storage is not set up';
    }
    let fetched;
    try {
      fetched = await this.remote.fetch(address);
    } catch (error) {
      return `The picture was not imported: ${(error as Error).message}`;
    }
    if (!store) return null;

    const { data, info } = fetched;
    try {
      await this.storage.put(storyImageKey(story.storyId), data, info.mimeType);
      const updatedAt = new Date();
      await this.images.manager.transaction(async (manager) => {
        await manager.upsert(
          StoryImage,
          {
            storyId: story.id,
            mimeType: info.mimeType,
            width: info.width,
            height: info.height,
            updatedAt,
          },
          ['storyId'],
        );
        await manager.update(
          Story,
          { id: story.id },
          { imageUpdatedAt: updatedAt },
        );
        await this.audit.record(
          {
            by,
            action: 'story.image_changed',
            entityType: 'story',
            entityId: story.id,
            changes: {
              storyId: story.storyId,
              type: info.mimeType,
              width: info.width,
              height: info.height,
              bytes: data.length,
              source: 'import',
            },
          },
          manager,
        );
      });
    } catch (error) {
      return `The picture was not imported: ${(error as Error).message}`;
    }
    return null;
  }

  // ---------------------------------------------------------------- the story settings

  async getSettings(): Promise<StorySettings> {
    const row = await this.settings.findOne({
      where: { id: STORY_SETTINGS_ID },
    });
    if (!row) throw new NotFoundException('The story settings are missing');
    return row;
  }

  async view(): Promise<StorySettingsView> {
    const row = await this.getSettings();
    return {
      aspectWidth: row.aspectWidth,
      aspectHeight: row.aspectHeight,
      thumbnailUrl: `/settings/stories/thumbnail?v=${row.thumbnailUpdatedAt.getTime()}`,
      storageConfigured: this.storage.isConfigured(),
    };
  }

  /** Sets the shape pictures are cropped to. Pictures already on stories are not touched. */
  async setAspectRatio(
    width: number,
    height: number,
    by: Caller,
  ): Promise<StorySettingsView> {
    const sides = [width, height];
    if (
      !sides.every(
        (side) =>
          Number.isInteger(side) && side >= 1 && side <= MAX_ASPECT_SIDE,
      )
    ) {
      throw new BadRequestException(
        `The aspect ratio needs two whole numbers from 1 to ${MAX_ASPECT_SIDE}`,
      );
    }
    const before = await this.getSettings();
    if (before.aspectWidth !== width || before.aspectHeight !== height) {
      await this.settings.manager.transaction(async (manager) => {
        await manager.update(
          StorySettings,
          { id: STORY_SETTINGS_ID },
          { aspectWidth: width, aspectHeight: height },
        );
        await this.audit.record(
          {
            by,
            action: 'story_settings.aspect_ratio_changed',
            entityType: ENTITY,
            entityId: String(STORY_SETTINGS_ID),
            changes: {
              aspectRatio: [
                `${before.aspectWidth}:${before.aspectHeight}`,
                `${width}:${height}`,
              ],
            },
          },
          manager,
        );
      });
    }
    return this.view();
  }

  /**
   * Replaces the default thumbnail. It can be replaced but never removed, and it is always the same
   * file in storage, so its address never changes.
   */
  async setThumbnail(
    data: Buffer,
    mimeType: string,
    by: Caller,
  ): Promise<StorySettingsView> {
    const settings = await this.getSettings();
    const info = this.check(
      data,
      mimeType,
      MAX_THUMBNAIL_BYTES,
      'thumbnail',
      settings,
    );
    this.assertStorage();
    try {
      await this.storage.put(DEFAULT_THUMBNAIL_KEY, data, info.mimeType);
    } catch (error) {
      throw unavailable(error);
    }
    await this.settings.manager.transaction(async (manager) => {
      await manager.update(
        StorySettings,
        { id: STORY_SETTINGS_ID },
        { thumbnailMimeType: info.mimeType, thumbnailUpdatedAt: new Date() },
      );
      await this.audit.record(
        {
          by,
          action: 'story_settings.thumbnail_changed',
          entityType: ENTITY,
          entityId: String(STORY_SETTINGS_ID),
          changes: {
            type: info.mimeType,
            width: info.width,
            height: info.height,
            bytes: data.length,
          },
        },
        manager,
      );
    });
    return this.view();
  }

  /** Puts the thumbnail that ships with the installation back in place of the one that was set. */
  async resetThumbnail(by: Caller): Promise<StorySettingsView> {
    await this.getSettings();
    this.assertStorage();
    try {
      await this.storage.put(
        DEFAULT_THUMBNAIL_KEY,
        deliveredThumbnail(),
        'image/png',
      );
    } catch (error) {
      throw unavailable(error);
    }
    await this.settings.manager.transaction(async (manager) => {
      await manager.update(
        StorySettings,
        { id: STORY_SETTINGS_ID },
        { thumbnailMimeType: 'image/png', thumbnailUpdatedAt: new Date() },
      );
      await this.audit.record(
        {
          by,
          action: 'story_settings.thumbnail_reset',
          entityType: ENTITY,
          entityId: String(STORY_SETTINGS_ID),
          changes: {},
        },
        manager,
      );
    });
    return this.view();
  }

  /** The default thumbnail, for the route that serves it. */
  async getThumbnail(): Promise<StoredImage> {
    const row = await this.getSettings();
    this.assertStorage();
    let file = await this.read(DEFAULT_THUMBNAIL_KEY);
    if (!file) {
      await this.ensureDefaultThumbnail();
      file = await this.read(DEFAULT_THUMBNAIL_KEY);
    }
    if (!file) throw new NotFoundException('There is no default thumbnail');
    return { ...file, updatedAt: row.thumbnailUpdatedAt };
  }

  // ---------------------------------------------------------------- helpers

  private assertStorage(): void {
    if (!this.storage.isConfigured()) {
      throw new ServiceUnavailableException(
        'File storage is not set up, so pictures cannot be kept',
      );
    }
  }

  private async read(key: string) {
    this.assertStorage();
    try {
      return await this.storage.get(key);
    } catch (error) {
      throw unavailable(error);
    }
  }

  private check(
    data: Buffer,
    mimeType: string,
    limit: number,
    what: string,
    settings: StorySettings,
  ) {
    const claimed = mimeType.split(';')[0].trim().toLowerCase();
    if (!(IMAGE_TYPES as readonly string[]).includes(claimed)) {
      throw new BadRequestException(
        `The ${what} must be a PNG, JPEG or WebP image`,
      );
    }
    if (!data.length) {
      throw new BadRequestException(`The ${what} file is empty`);
    }
    if (data.length > limit) {
      throw new PayloadTooLargeException(
        `The ${what} must be at most ${limit / (1024 * 1024)} MB`,
      );
    }
    const info = inspectImage(data);
    if (!info || info.mimeType !== claimed) {
      throw new BadRequestException(`The file is not a valid ${claimed} image`);
    }
    if (info.width > MAX_IMAGE_SIDE || info.height > MAX_IMAGE_SIDE) {
      throw new BadRequestException(
        `The ${what} can be at most ${MAX_IMAGE_SIDE} pixels wide or high`,
      );
    }
    if (
      !hasAspectRatio(
        info.width,
        info.height,
        settings.aspectWidth,
        settings.aspectHeight,
      )
    ) {
      throw new BadRequestException(
        `The ${what} must be cropped to ${settings.aspectWidth}:${settings.aspectHeight} (this one is ${info.width}x${info.height})`,
      );
    }
    return info;
  }
}
