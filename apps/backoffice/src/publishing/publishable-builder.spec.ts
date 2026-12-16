import { createHash } from 'node:crypto';
import { Story } from '@iverify/backoffice-db';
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
  let storage: { get: jest.Mock };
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
    storage = { get: jest.fn() };
    builder = new PublishableBuilder(
      verdicts as never,
      categories as never,
      media as never,
      { get: () => ({ language: 'fr' }) } as never,
      storage as never,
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
      evidenceFiles: [],
      textImages: [],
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

    it('is what it was before evidence files were sent, for a story that has none', async () => {
      const publishable = await builder.build(story());
      const { image, evidenceFiles, textImages, ...rest } = publishable;
      expect(textImages).toEqual([]);
      expect(evidenceFiles).toEqual([]);
      // The same fingerprint a story published earlier was given, so it does not read as changed
      const earlier = createHash('sha256')
        .update(
          JSON.stringify({
            ...rest,
            image: image && { hash: image.hash, mimeType: image.mimeType },
          }),
        )
        .digest('hex');
      expect(builder.fingerprint(publishable)).toBe(earlier);
    });
  });

  describe('the files of the references', () => {
    const withFiles = (items: unknown[]) =>
      story({ evidenceItems: items as never });
    const item = (id: string, file: unknown, extra: object = {}) => ({
      id,
      kind: 'media',
      title: `Reference ${id}`,
      observed: '',
      link: 'https://example.org/source',
      notes: '',
      file,
      ...extra,
    });
    const photo = {
      name: 'My private holiday.jpg',
      mimeType: 'image/jpeg',
      size: 10,
      hash: 'photo-hash',
    };
    const clip = {
      name: 'clip.MOV',
      mimeType: 'video/quicktime',
      size: 20,
      hash: 'clip-hash',
    };

    it('lists the photos and videos in the order of the references, numbered as the text cites them', async () => {
      const { evidenceFiles } = await builder.build(
        withFiles([
          item('a', null),
          item('b', photo),
          item('c', clip, { link: '' }),
        ]),
      );
      expect(
        evidenceFiles.map(({ load, ...rest }) => ({
          ...rest,
          loads: typeof load,
        })),
      ).toEqual([
        {
          number: 2,
          id: 'b',
          title: 'Reference b',
          link: 'https://example.org/source',
          kind: 'image',
          mimeType: 'image/jpeg',
          hash: 'photo-hash',
          fileName: 'story-2026-001-evidence-2.jpg',
          loads: 'function',
        },
        {
          number: 3,
          id: 'c',
          title: 'Reference c',
          link: '',
          kind: 'video',
          mimeType: 'video/quicktime',
          hash: 'clip-hash',
          fileName: 'story-2026-001-evidence-3.mov',
          loads: 'function',
        },
      ]);
    });

    it('tells recordings and PDFs apart and gives each the ending of its type', async () => {
      const of = (mimeType: string) => ({ ...photo, mimeType });
      const { evidenceFiles } = await builder.build(
        withFiles([
          item('a', of('audio/mpeg')),
          item('b', of('audio/mp4')),
          item('c', of('audio/ogg')),
          item('d', of('audio/wav')),
          item('e', of('application/pdf')),
        ]),
      );
      expect(evidenceFiles.map((file) => [file.kind, file.fileName])).toEqual([
        ['audio', 'story-2026-001-evidence-1.mp3'],
        ['audio', 'story-2026-001-evidence-2.m4a'],
        ['audio', 'story-2026-001-evidence-3.ogg'],
        ['audio', 'story-2026-001-evidence-4.wav'],
        ['document', 'story-2026-001-evidence-5.pdf'],
      ]);
    });

    it('lists the pictures of the justification, reads one only when asked, and leaves the fingerprint of a text without them as it was', async () => {
      const id = 'a'.repeat(32);
      const plain = await builder.build(withFiles([]));
      expect(plain.textImages).toEqual([]);
      const { textImages: _none, ...before } = plain;
      expect(builder.fingerprint(plain)).toBe(
        builder.fingerprint({ ...before, textImages: [] }),
      );

      const story = withFiles([]);
      story.ratingJustification = `<p>See</p><img src="/stories/${story.id}/text-images/${id}" alt="A map">`;
      const { textImages } = await builder.build(story);
      expect(textImages.map(({ load, ...rest }) => rest)).toEqual([
        {
          id,
          address: `/stories/${story.id}/text-images/${id}`,
          alt: 'A map',
        },
      ]);
      storage.get.mockClear();
      storage.get.mockResolvedValueOnce({
        data: Buffer.from('png'),
        mimeType: 'image/png',
      });
      await expect(textImages[0].load()).resolves.toMatchObject({
        fileName: 'story-2026-001-text-1.png',
        mimeType: 'image/png',
      });
      expect(storage.get).toHaveBeenCalledWith(
        `stories/story-2026-001/text/${id}`,
      );
      storage.get.mockResolvedValueOnce(null);
      await expect(textImages[0].load()).rejects.toThrow(
        /Picture 1 of the justification is missing/,
      );
    });

    it('never puts the original name of a file in the name it is given on the site', async () => {
      const { evidenceFiles } = await builder.build(
        withFiles([item('b', photo)]),
      );
      expect(evidenceFiles[0].fileName).not.toMatch(/holiday|private/i);
    });

    it('reads nothing from storage until a file is asked for', async () => {
      const { evidenceFiles } = await builder.build(
        withFiles([item('b', photo)]),
      );
      expect(storage.get).not.toHaveBeenCalled();
      storage.get.mockResolvedValue({
        data: Buffer.from('jpeg-bytes'),
        mimeType: 'image/jpeg',
      });
      await expect(evidenceFiles[0].load()).resolves.toEqual(
        Buffer.from('jpeg-bytes'),
      );
      expect(storage.get).toHaveBeenCalledWith(
        'stories/story-2026-001/evidence/b',
      );
    });

    it('says a missing file is missing, naming the reference, and that waiting will not help', async () => {
      storage.get.mockResolvedValue(null);
      const { evidenceFiles } = await builder.build(
        withFiles([item('b', photo)]),
      );
      await expect(evidenceFiles[0].load()).rejects.toMatchObject({
        name: 'PublishingError',
        retryable: false,
        message: expect.stringContaining('reference [1] (Reference b)'),
      });
    });

    it('turns a failure of storage into a failure to publish, retryable when storage may recover', async () => {
      const { evidenceFiles } = await builder.build(
        withFiles([item('b', photo)]),
      );
      storage.get.mockRejectedValue(new StorageError('S3 is down', true));
      await expect(evidenceFiles[0].load()).rejects.toMatchObject({
        retryable: true,
        message: expect.stringContaining('S3 is down'),
      });
    });

    it('tells a file kept before hashes were added apart by what the story says about it', async () => {
      const old = { name: 'a.jpg', mimeType: 'image/jpeg', size: 5 };
      const [first] = (await builder.build(withFiles([item('b', old)])))
        .evidenceFiles;
      const [again] = (await builder.build(withFiles([item('b', old)])))
        .evidenceFiles;
      const [other] = (
        await builder.build(withFiles([item('b', { ...old, size: 6 })]))
      ).evidenceFiles;
      expect(first.hash).toBe(again.hash);
      expect(first.hash).not.toBe(other.hash);
    });

    it('changes the fingerprint when a file is added, replaced or taken off, and not when only the story is read again', async () => {
      const none = builder.fingerprint(await builder.build(story()));
      const one = builder.fingerprint(
        await builder.build(withFiles([item('b', photo)])),
      );
      const same = builder.fingerprint(
        await builder.build(withFiles([item('b', photo)])),
      );
      const replaced = builder.fingerprint(
        await builder.build(
          withFiles([item('b', { ...photo, hash: 'another' })]),
        ),
      );
      expect(one).not.toBe(none);
      expect(same).toBe(one);
      expect(replaced).not.toBe(one);
      expect(storage.get).not.toHaveBeenCalled();
    });
  });
});
