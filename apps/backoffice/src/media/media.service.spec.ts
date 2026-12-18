import {
  BadRequestException,
  NotFoundException,
  PayloadTooLargeException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Caller } from '../common/caller';
import { StorageError } from '../storage/object-storage';
import { DEFAULT_THUMBNAIL_KEY } from './default-thumbnail';
import { solidPng } from './image-info';
import { MediaService } from './media.service';

const caller = { user: { id: 'u1', name: 'Sam' }, ip: '1.1.1.1' } as Caller;

const png = (width: number, height: number) =>
  solidPng(width, height, [10, 20, 30]);

describe('MediaService', () => {
  let manager: {
    upsert: jest.Mock;
    update: jest.Mock;
    delete: jest.Mock;
  };
  let images: { manager: unknown };
  let settingsRepo: {
    manager: unknown;
    findOne: jest.Mock;
    update: jest.Mock;
  };
  let stories: { forEditing: jest.Mock; entity: jest.Mock };
  let storage: {
    isConfigured: jest.Mock;
    put: jest.Mock;
    get: jest.Mock;
    exists: jest.Mock;
    delete: jest.Mock;
  };
  let audit: { record: jest.Mock };
  let remote: { fetch: jest.Mock };
  let files: Map<string, { data: Buffer; mimeType: string }>;
  let service: MediaService;

  const story = {
    id: 's1',
    storyId: 'STORY-2026-001',
    imageUpdatedAt: null as Date | null,
  };
  const settings = {
    id: 1,
    aspectWidth: 16,
    aspectHeight: 9,
    thumbnailUpdatedAt: new Date('2026-10-15T00:00:00Z'),
    thumbnailMimeType: 'image/png',
  };

  beforeEach(() => {
    manager = {
      upsert: jest.fn().mockResolvedValue(undefined),
      update: jest.fn().mockResolvedValue(undefined),
      delete: jest.fn().mockResolvedValue(undefined),
    };
    const transactional = {
      transaction: (run: (m: unknown) => Promise<void>) => run(manager),
    };
    images = { manager: transactional };
    settingsRepo = {
      manager: transactional,
      findOne: jest.fn().mockResolvedValue(settings),
      update: jest.fn().mockResolvedValue(undefined),
    };
    stories = {
      forEditing: jest.fn().mockResolvedValue({ ...story }),
      entity: jest.fn().mockResolvedValue({ ...story }),
    };
    files = new Map();
    storage = {
      isConfigured: jest.fn().mockReturnValue(true),
      put: jest.fn(async (key: string, data: Buffer, mimeType: string) => {
        files.set(key, { data, mimeType });
      }),
      get: jest.fn(async (key: string) => files.get(key) ?? null),
      exists: jest.fn(async (key: string) => files.has(key)),
      delete: jest.fn(async (key: string) => void files.delete(key)),
    };
    audit = { record: jest.fn().mockResolvedValue(undefined) };
    remote = { fetch: jest.fn() };
    service = new MediaService(
      images as never,
      settingsRepo as never,
      stories as never,
      storage as never,
      remote as never,
      audit as never,
    );
  });

  describe('putting a picture on a story', () => {
    it('keeps the file in storage under a name made from the story ID, marks the story and audits it', async () => {
      const data = png(1600, 900);
      const at = await service.setStoryImage('s1', data, 'image/png', caller);

      expect(stories.forEditing).toHaveBeenCalledWith('s1', caller.user);
      expect(storage.put).toHaveBeenCalledWith(
        'stories/story-2026-001',
        data,
        'image/png',
      );
      expect(manager.upsert).toHaveBeenCalledWith(
        expect.anything(),
        {
          storyId: 's1',
          mimeType: 'image/png',
          width: 1600,
          height: 900,
          updatedAt: at,
        },
        ['storyId'],
      );
      expect(manager.update).toHaveBeenCalledWith(
        expect.anything(),
        { id: 's1' },
        { imageUpdatedAt: at },
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'story.image_changed',
          entityId: 's1',
          changes: expect.objectContaining({ width: 1600, bytes: data.length }),
        }),
        manager,
      );
    });

    it('replaces the file of an earlier picture, whatever its type', async () => {
      await service.setStoryImage('s1', png(160, 90), 'image/png', caller);
      await service.setStoryImage('s1', png(320, 180), 'image/png', caller);
      expect(storage.put.mock.calls.map(([key]) => key)).toEqual([
        'stories/story-2026-001',
        'stories/story-2026-001',
      ]);
      expect(files.size).toBe(1);
    });

    it('does not touch a story that can no longer be edited', async () => {
      stories.forEditing.mockRejectedValue(new Error('unpublished'));
      await expect(
        service.setStoryImage('s1', png(160, 90), 'image/png', caller),
      ).rejects.toThrow('unpublished');
      expect(storage.put).not.toHaveBeenCalled();
      expect(manager.upsert).not.toHaveBeenCalled();
    });

    it('says so when there is nowhere to keep pictures', async () => {
      storage.isConfigured.mockReturnValue(false);
      await expect(
        service.setStoryImage('s1', png(160, 90), 'image/png', caller),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(manager.upsert).not.toHaveBeenCalled();
    });

    it('does not mark the story when storage fails', async () => {
      storage.put.mockRejectedValue(new StorageError('S3 is down', true));
      await expect(
        service.setStoryImage('s1', png(160, 90), 'image/png', caller),
      ).rejects.toThrow(ServiceUnavailableException);
      expect(manager.upsert).not.toHaveBeenCalled();
      expect(manager.update).not.toHaveBeenCalled();
    });

    it.each([
      ['a type that is not an image type we take', 'image/gif'],
      ['an SVG', 'image/svg+xml'],
      ['text', 'text/plain'],
    ])('refuses %s', async (_name, type) => {
      await expect(
        service.setStoryImage('s1', png(160, 90), type, caller),
      ).rejects.toThrow(/PNG, JPEG or WebP/);
      expect(storage.put).not.toHaveBeenCalled();
    });

    it('refuses bytes that are not the image type they claim', async () => {
      await expect(
        service.setStoryImage('s1', png(160, 90), 'image/jpeg', caller),
      ).rejects.toThrow(/not a valid image\/jpeg image/);
      await expect(
        service.setStoryImage('s1', Buffer.from('nope'), 'image/png', caller),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('refuses an empty file and one that is too large', async () => {
      await expect(
        service.setStoryImage('s1', Buffer.alloc(0), 'image/png', caller),
      ).rejects.toThrow(/empty/);
      await expect(
        service.setStoryImage(
          's1',
          Buffer.alloc(5 * 1024 * 1024 + 1),
          'image/png',
          caller,
        ),
      ).rejects.toBeInstanceOf(PayloadTooLargeException);
    });

    it('refuses a picture that is not cropped to the configured shape, and says so', async () => {
      await expect(
        service.setStoryImage('s1', png(1000, 1000), 'image/png', caller),
      ).rejects.toThrow('must be cropped to 16:9 (this one is 1000x1000)');
      expect(storage.put).not.toHaveBeenCalled();
    });

    it('refuses a picture that is too large in pixels', async () => {
      await expect(
        service.setStoryImage('s1', png(7200, 4050), 'image/png', caller),
      ).rejects.toThrow(/at most 6000 pixels/);
    });
  });

  describe('taking the picture off', () => {
    beforeEach(() => {
      stories.forEditing.mockResolvedValue({
        ...story,
        imageUpdatedAt: new Date(),
      });
      files.set('stories/story-2026-001', {
        data: png(160, 90),
        mimeType: 'image/png',
      });
    });

    it('clears the story, deletes the file and audits it', async () => {
      await service.removeStoryImage('s1', caller);
      expect(manager.delete).toHaveBeenCalledWith(expect.anything(), {
        storyId: 's1',
      });
      expect(manager.update).toHaveBeenCalledWith(
        expect.anything(),
        { id: 's1' },
        { imageUpdatedAt: null },
      );
      expect(storage.delete).toHaveBeenCalledWith('stories/story-2026-001');
      expect(files.size).toBe(0);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'story.image_removed' }),
        manager,
      );
    });

    it('is done even when the file cannot be removed', async () => {
      storage.delete.mockRejectedValue(new StorageError('S3 is down', true));
      await expect(
        service.removeStoryImage('s1', caller),
      ).resolves.toBeUndefined();
      expect(manager.update).toHaveBeenCalled();
    });

    it('does nothing for a story with no picture', async () => {
      stories.forEditing.mockResolvedValue({ ...story });
      await service.removeStoryImage('s1', caller);
      expect(manager.delete).not.toHaveBeenCalled();
      expect(storage.delete).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });
  });

  describe('reading a picture', () => {
    it('gives the stored picture, with the time it was set', async () => {
      const updatedAt = new Date('2026-10-15T01:00:00Z');
      stories.entity.mockResolvedValue({ ...story, imageUpdatedAt: updatedAt });
      const data = png(160, 90);
      files.set('stories/story-2026-001', { data, mimeType: 'image/png' });
      await expect(service.getStoryImage('s1')).resolves.toEqual({
        data,
        mimeType: 'image/png',
        updatedAt,
      });
    });

    it('says when the story has none', async () => {
      await expect(service.getStoryImage('s1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(storage.get).not.toHaveBeenCalled();
    });

    it('says when the file has gone missing from storage', async () => {
      stories.entity.mockResolvedValue({
        ...story,
        imageUpdatedAt: new Date(),
      });
      await expect(service.getStoryImage('s1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('the picture a story is published with', () => {
    beforeEach(() => {
      files.set(DEFAULT_THUMBNAIL_KEY, {
        data: png(320, 180),
        mimeType: 'image/png',
      });
    });

    it("is the story's own picture when it has one", async () => {
      const data = png(640, 360);
      files.set('stories/story-2026-001', { data, mimeType: 'image/png' });
      const image = await service.imageForPublication({
        ...story,
        imageUpdatedAt: new Date(),
      } as never);
      expect(image?.data).toBe(data);
      expect(image?.fileName).toBe('story-2026-001.png');
      expect(image?.hash).toMatch(/^[0-9a-f]{64}$/);
    });

    it('is the default thumbnail when it has none, without looking for a picture', async () => {
      const image = await service.imageForPublication(story as never);
      expect(storage.get).toHaveBeenCalledTimes(1);
      expect(storage.get).toHaveBeenCalledWith(DEFAULT_THUMBNAIL_KEY);
      expect(image?.mimeType).toBe('image/png');
    });

    it('falls back to the default thumbnail when the picture file has gone missing', async () => {
      const image = await service.imageForPublication({
        ...story,
        imageUpdatedAt: new Date(),
      } as never);
      expect(storage.get).toHaveBeenCalledWith('stories/story-2026-001');
      expect(image?.data).toEqual(png(320, 180));
    });

    it('carries the description of the picture, and tells it apart by it', async () => {
      const plain = await service.imageForPublication(story as never);
      const described = await service.imageForPublication({
        ...story,
        imageAltText: 'A flooded street',
      } as never);
      expect(plain?.altText).toBe('');
      expect(described?.altText).toBe('A flooded street');
      expect(described?.hash).not.toBe(plain?.hash);
    });

    it('has the same hash for the same bytes and another for other bytes', async () => {
      const first = await service.imageForPublication(story as never);
      const again = await service.imageForPublication(story as never);
      expect(again?.hash).toBe(first?.hash);

      files.set(DEFAULT_THUMBNAIL_KEY, {
        data: png(640, 360),
        mimeType: 'image/png',
      });
      expect(
        (await service.imageForPublication(story as never))?.hash,
      ).not.toBe(first?.hash);
    });

    it('puts the delivered thumbnail back when the default has gone missing', async () => {
      files.clear();
      const image = await service.imageForPublication(story as never);
      expect(files.has(DEFAULT_THUMBNAIL_KEY)).toBe(true);
      expect(image?.mimeType).toBe('image/png');
    });

    it('is nothing at all when there is nowhere to keep pictures, and asks storage nothing', async () => {
      storage.isConfigured.mockReturnValue(false);
      await expect(
        service.imageForPublication(story as never),
      ).resolves.toBeNull();
      expect(storage.get).not.toHaveBeenCalled();
    });

    it('passes on a failure of storage, to be tried again', async () => {
      const failure = new StorageError('S3 is down', true);
      storage.get.mockRejectedValue(failure);
      await expect(service.imageForPublication(story as never)).rejects.toBe(
        failure,
      );
    });
  });

  describe('bringing in the picture of a story from an address', () => {
    const target = { id: 's1', storyId: 'STORY-2026-001' };
    const fetched = () => ({
      data: png(120, 80),
      info: { mimeType: 'image/png', width: 120, height: 80 },
    });

    it('keeps it under the name made from the story ID, whatever its shape, and audits where it came from', async () => {
      remote.fetch.mockResolvedValue(fetched());
      await expect(
        service.importStoryPicture(target, 'https://x.org/a.png', caller, true),
      ).resolves.toBeNull();

      expect(remote.fetch).toHaveBeenCalledWith('https://x.org/a.png');
      expect(storage.put).toHaveBeenCalledWith(
        'stories/story-2026-001',
        expect.any(Buffer),
        'image/png',
      );
      expect(manager.upsert).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ storyId: 's1', width: 120, height: 80 }),
        ['storyId'],
      );
      expect(manager.update).toHaveBeenCalledWith(
        expect.anything(),
        { id: 's1' },
        { imageUpdatedAt: expect.any(Date) },
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'story.image_changed',
          changes: expect.objectContaining({ source: 'import' }),
        }),
        manager,
      );
    });

    it('fetches and checks, and keeps nothing, in a dry run', async () => {
      remote.fetch.mockResolvedValue(fetched());
      await expect(
        service.importStoryPicture(
          target,
          'https://x.org/a.png',
          caller,
          false,
        ),
      ).resolves.toBeNull();
      expect(remote.fetch).toHaveBeenCalled();
      expect(storage.put).not.toHaveBeenCalled();
      expect(manager.upsert).not.toHaveBeenCalled();
    });

    it('gives a warning, not an error, when the picture cannot be fetched', async () => {
      remote.fetch.mockRejectedValue(new Error('answered 404'));
      await expect(
        service.importStoryPicture(target, 'https://x.org/a.png', caller, true),
      ).resolves.toBe('The picture was not imported: answered 404');
      expect(storage.put).not.toHaveBeenCalled();
    });

    it('gives a warning when storage fails, and does not mark the story', async () => {
      remote.fetch.mockResolvedValue(fetched());
      storage.put.mockRejectedValue(new StorageError('S3 is down', true));
      const warning = await service.importStoryPicture(
        target,
        'https://x.org/a.png',
        caller,
        true,
      );
      expect(warning).toMatch(/not imported: S3 is down/);
      expect(manager.update).not.toHaveBeenCalled();
    });

    it('says so, without fetching, when there is nowhere to keep pictures', async () => {
      storage.isConfigured.mockReturnValue(false);
      await expect(
        service.importStoryPicture(target, 'https://x.org/a.png', caller, true),
      ).resolves.toMatch(/file storage is not set up/);
      expect(remote.fetch).not.toHaveBeenCalled();
    });
  });

  describe('the delivered default thumbnail', () => {
    it('is put in storage at start-up when it is not there, under the one fixed name', async () => {
      await service.onApplicationBootstrap();
      expect(storage.put).toHaveBeenCalledWith(
        DEFAULT_THUMBNAIL_KEY,
        expect.any(Buffer),
        'image/png',
      );
      expect(settingsRepo.update).toHaveBeenCalled();
    });

    it('is left alone when a thumbnail is already there', async () => {
      files.set(DEFAULT_THUMBNAIL_KEY, {
        data: png(320, 180),
        mimeType: 'image/jpeg',
      });
      await service.onApplicationBootstrap();
      expect(storage.put).not.toHaveBeenCalled();
    });

    it('does nothing without storage, and does not stop the app when storage fails', async () => {
      storage.isConfigured.mockReturnValue(false);
      await service.onApplicationBootstrap();
      expect(storage.exists).not.toHaveBeenCalled();

      storage.isConfigured.mockReturnValue(true);
      storage.exists.mockRejectedValue(new StorageError('S3 is down', true));
      await expect(service.onApplicationBootstrap()).resolves.toBeUndefined();
    });
  });

  describe('the settings', () => {
    it('shows the shape, where the default thumbnail is and whether pictures can be kept', async () => {
      await expect(service.view()).resolves.toEqual({
        aspectWidth: 16,
        aspectHeight: 9,
        thumbnailUrl: `/settings/stories/thumbnail?v=${settings.thumbnailUpdatedAt.getTime()}`,
        storageConfigured: true,
      });
      storage.isConfigured.mockReturnValue(false);
      expect((await service.view()).storageConfigured).toBe(false);
    });

    it('changes the shape and audits the change', async () => {
      await service.setAspectRatio(4, 3, caller);
      expect(manager.update).toHaveBeenCalledWith(
        expect.anything(),
        { id: 1 },
        { aspectWidth: 4, aspectHeight: 3 },
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'story_settings.aspect_ratio_changed',
          changes: { aspectRatio: ['16:9', '4:3'] },
        }),
        manager,
      );
    });

    it('takes the 1.91:1 shape, which is 191 to 100', async () => {
      await service.setAspectRatio(191, 100, caller);
      expect(manager.update).toHaveBeenCalledWith(
        expect.anything(),
        { id: 1 },
        { aspectWidth: 191, aspectHeight: 100 },
      );
    });

    it('does nothing when the shape is the same', async () => {
      await service.setAspectRatio(16, 9, caller);
      expect(manager.update).not.toHaveBeenCalled();
    });

    it.each([
      [0, 9],
      [16, -1],
      [1.5, 2],
      [1001, 9],
    ])('refuses the shape %p:%p', async (width, height) => {
      await expect(
        service.setAspectRatio(width, height, caller),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('replaces the default thumbnail, always under the same name', async () => {
      const data = png(320, 180);
      await service.setThumbnail(data, 'image/png', caller);
      expect(storage.put).toHaveBeenCalledWith(
        DEFAULT_THUMBNAIL_KEY,
        data,
        'image/png',
      );
      expect(manager.update).toHaveBeenCalledWith(
        expect.anything(),
        { id: 1 },
        expect.objectContaining({ thumbnailMimeType: 'image/png' }),
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'story_settings.thumbnail_changed' }),
        manager,
      );
    });

    it('refuses a thumbnail of another shape or a larger size', async () => {
      await expect(
        service.setThumbnail(png(300, 300), 'image/png', caller),
      ).rejects.toThrow(/16:9/);
      await expect(
        service.setThumbnail(
          Buffer.alloc(2 * 1024 * 1024 + 1),
          'image/png',
          caller,
        ),
      ).rejects.toBeInstanceOf(PayloadTooLargeException);
      expect(storage.put).not.toHaveBeenCalled();
    });

    it('puts the delivered thumbnail back, under the same name, and audits it', async () => {
      await service.resetThumbnail(caller);
      expect(storage.put).toHaveBeenCalledWith(
        DEFAULT_THUMBNAIL_KEY,
        expect.any(Buffer),
        'image/png',
      );
      expect(manager.update).toHaveBeenCalledWith(
        expect.anything(),
        { id: 1 },
        expect.objectContaining({ thumbnailMimeType: 'image/png' }),
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'story_settings.thumbnail_reset' }),
        manager,
      );
    });

    it('cannot put the delivered thumbnail back without storage', async () => {
      storage.isConfigured.mockReturnValue(false);
      await expect(service.resetThumbnail(caller)).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
    });

    it('cannot replace the thumbnail without storage', async () => {
      storage.isConfigured.mockReturnValue(false);
      await expect(
        service.setThumbnail(png(320, 180), 'image/png', caller),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
    });

    it('serves the default thumbnail, and puts the delivered one back if it is missing', async () => {
      files.set(DEFAULT_THUMBNAIL_KEY, {
        data: png(320, 180),
        mimeType: 'image/png',
      });
      await expect(service.getThumbnail()).resolves.toMatchObject({
        mimeType: 'image/png',
        updatedAt: settings.thumbnailUpdatedAt,
      });

      files.clear();
      await expect(service.getThumbnail()).resolves.toMatchObject({
        mimeType: 'image/png',
      });
      expect(files.has(DEFAULT_THUMBNAIL_KEY)).toBe(true);
    });
  });
});
