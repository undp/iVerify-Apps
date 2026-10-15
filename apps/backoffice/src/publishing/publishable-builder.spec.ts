import { Story } from '../database/entities/story.entity';
import { StorageError } from '../storage/object-storage';
import { PublishableBuilder } from './publishable-builder';

const story = (overrides: Partial<Story> = {}): Story =>
  ({
    storyId: 'STORY-2026-001',
    title: 'Water safety',
    subtitle: 'Mostly false',
    claim: 'The tap water is unsafe',
    ratingJustification: 'Because',
    evidenceAndReferences: '- a source',
    tags: ['water'],
    verdictId: 'v1',
    categoryId: 'c1',
    checkId: null,
    ...overrides,
  }) as Story;

describe('PublishableBuilder', () => {
  let verdicts: { get: jest.Mock };
  let categories: { get: jest.Mock };
  let media: { imageForPublication: jest.Mock };
  let builder: PublishableBuilder;

  beforeEach(() => {
    verdicts = { get: jest.fn().mockResolvedValue({ name: 'Faux' }) };
    categories = { get: jest.fn().mockResolvedValue({ name: 'Santé' }) };
    media = {
      imageForPublication: jest.fn().mockResolvedValue({
        data: Buffer.from('bytes'),
        mimeType: 'image/png',
        fileName: 'story-2026-001.png',
        hash: 'h1',
      }),
    };
    builder = new PublishableBuilder(
      verdicts as never,
      categories as never,
      media as never,
      { get: () => ({ language: 'fr' }) } as never,
    );
  });

  it('gathers the publishing fields, with the names in the language of the site', async () => {
    await expect(builder.build(story())).resolves.toEqual({
      storyId: 'STORY-2026-001',
      legacyId: null,
      language: 'fr',
      title: 'Water safety',
      subtitle: 'Mostly false',
      claim: 'The tap water is unsafe',
      ratingJustification: 'Because',
      evidenceAndReferences: '- a source',
      tags: ['water'],
      verdict: 'Faux',
      category: 'Santé',
      image: {
        data: Buffer.from('bytes'),
        mimeType: 'image/png',
        fileName: 'story-2026-001.png',
        hash: 'h1',
      },
    });
    expect(verdicts.get).toHaveBeenCalledWith('v1', 'fr');
    expect(categories.get).toHaveBeenCalledWith('c1', 'fr');
  });

  it('leaves out a verdict and a category the story does not have, without asking for them', async () => {
    const publishable = await builder.build(
      story({ verdictId: null, categoryId: null }),
    );
    expect(publishable.verdict).toBeNull();
    expect(publishable.category).toBeNull();
    expect(verdicts.get).not.toHaveBeenCalled();
    expect(categories.get).not.toHaveBeenCalled();
  });

  it('passes on the ID a story had in Meedan Check, as text, without saying what it is', async () => {
    expect((await builder.build(story({ checkId: 555123 }))).legacyId).toBe(
      '555123',
    );
    expect((await builder.build(story({ checkId: null }))).legacyId).toBeNull();
  });

  describe('the picture', () => {
    it('is none when there is nowhere to keep pictures', async () => {
      media.imageForPublication.mockResolvedValue(null);
      const publishable = await builder.build(story());
      expect(publishable.image).toBeNull();
      expect(() => builder.fingerprint(publishable)).not.toThrow();
    });

    it('turns a failure of storage into a failure to publish, retryable when storage may recover', async () => {
      media.imageForPublication.mockRejectedValue(
        new StorageError('S3 is down', true),
      );
      await expect(builder.build(story())).rejects.toMatchObject({
        name: 'PublishingError',
        retryable: true,
        message: expect.stringContaining('S3 is down'),
      });
      media.imageForPublication.mockRejectedValue(
        new StorageError('Access denied', false),
      );
      await expect(builder.build(story())).rejects.toMatchObject({
        retryable: false,
      });
    });

    it('lets other failures through as they are', async () => {
      const failure = new Error('boom');
      media.imageForPublication.mockRejectedValue(failure);
      await expect(builder.build(story())).rejects.toBe(failure);
    });
  });

  describe('fingerprint', () => {
    it('is the same for the same fields', async () => {
      const a = await builder.build(story());
      const b = await builder.build(story());
      expect(builder.fingerprint(a)).toBe(builder.fingerprint(b));
      expect(builder.fingerprint(a)).toMatch(/^[0-9a-f]{64}$/);
    });

    it('changes when anything the site shows changes', async () => {
      const base = builder.fingerprint(await builder.build(story()));
      for (const change of [
        { title: 'Other' },
        { claim: 'Other' },
        { ratingJustification: 'Other' },
        { tags: ['water', 'health'] },
      ]) {
        expect(
          builder.fingerprint(await builder.build(story(change))),
        ).not.toBe(base);
      }
      verdicts.get.mockResolvedValue({ name: 'Vrai' });
      expect(builder.fingerprint(await builder.build(story()))).not.toBe(base);
    });

    it('changes when the picture changes, and does not hold the picture itself', async () => {
      const base = builder.fingerprint(await builder.build(story()));
      media.imageForPublication.mockResolvedValue({
        data: Buffer.from('other bytes'),
        mimeType: 'image/png',
        fileName: 'story-2026-001.png',
        hash: 'h2',
      });
      expect(builder.fingerprint(await builder.build(story()))).not.toBe(base);
    });
  });
});
