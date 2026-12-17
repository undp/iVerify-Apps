import {
  PublishableEvidenceFile,
  PublishableTextImage,
  PublishableStory,
  PublishingError,
} from '../publishing/content-publisher';
import { WordPressError } from './wordpress.client';
import { WordPressPublisher } from './wordpress.publisher';

const story = (
  overrides: Partial<PublishableStory> = {},
): PublishableStory => ({
  storyId: 'STORY-2026-001',
  legacyId: null,
  language: 'en',
  title: 'Water safety',
  subtitle: '',
  claim: 'The tap water is unsafe',
  ratingJustification: 'Because',
  evidenceAndReferences: '',
  tags: [],
  verdict: 'False',
  category: 'Environment and Health',
  image: {
    data: Buffer.from('image-bytes'),
    mimeType: 'image/jpeg',
    fileName: 'story-2026-001.jpg',
    hash: 'hash-1',
    altText: '',
  },
  evidenceFiles: [],
  textImages: [],
  ...overrides,
});

const post = (id: number, status = 'publish') => ({
  id,
  link: `https://example.org/p/${id}`,
  status,
});

describe('WordPressPublisher', () => {
  let client: Record<string, jest.Mock>;
  let publisher: WordPressPublisher;

  const sent = () =>
    client.createPost.mock.calls[0]?.[0] ?? client.updatePost.mock.calls[0][1];
  const referenceOf = (postId: number) => JSON.stringify({ postId });

  beforeEach(() => {
    client = {
      isConfigured: jest.fn().mockReturnValue(true),
      currentUser: jest.fn().mockResolvedValue({ id: 3 }),
      findPostByField: jest.fn().mockResolvedValue(null),
      createPost: jest.fn().mockResolvedValue(post(100)),
      updatePost: jest.fn(async (id: number) => post(id)),
      uploadMedia: jest.fn().mockResolvedValue({ id: 77 }),
      setMediaAltText: jest.fn().mockResolvedValue(undefined),
      trashPost: jest.fn().mockResolvedValue(undefined),
      listCategories: jest.fn().mockResolvedValue([]),
      createCategory: jest.fn().mockResolvedValue({ id: 20, name: 'False' }),
      searchTags: jest.fn().mockResolvedValue([]),
      createTag: jest
        .fn()
        .mockImplementation(async (name: string) => ({ id: 50, name })),
    };
    publisher = new WordPressPublisher(client as never);
  });

  it('is configured when its client is', () => {
    expect(publisher.isConfigured()).toBe(true);
    client.isConfigured.mockReturnValue(false);
    expect(publisher.isConfigured()).toBe(false);
  });

  describe('publishing for the first time', () => {
    it('looks for an earlier post by the story ID, creates the post and returns its reference and address', async () => {
      const item = await publisher.publish(story(), null);

      expect(client.findPostByField).toHaveBeenCalledTimes(1);
      expect(client.findPostByField).toHaveBeenCalledWith(
        'story_id',
        'STORY-2026-001',
      );
      expect(client.createPost).toHaveBeenCalledTimes(1);
      expect(client.updatePost).not.toHaveBeenCalled();
      expect(JSON.parse(item.reference)).toEqual({
        postId: 100,
        mediaId: 77,
        imageHash: 'hash-1',
      });
      expect(item.url).toBe('https://example.org/p/100');
    });

    it('authors the post as the service user and sends the fields the theme reads', async () => {
      await publisher.publish(story({ subtitle: 'Mostly false' }), null);
      expect(sent()).toMatchObject({
        author: 3,
        title: 'Water safety',
        status: 'publish',
        fields: {
          story_id: 'STORY-2026-001',
          factchecking_status: 'False',
          claim: 'The tap water is unsafe',
          subtitle: 'Mostly false',
          category: 'Environment and Health',
        },
      });
    });

    it('does not create a second post when one made just before a failure is found', async () => {
      client.findPostByField.mockResolvedValue(post(77, 'publish'));
      const item = await publisher.publish(story(), null);
      expect(client.createPost).not.toHaveBeenCalled();
      expect(client.updatePost).toHaveBeenCalledWith(77, expect.any(Object));
      expect(JSON.parse(item.reference).postId).toBe(77);
    });
  });

  describe('the picture', () => {
    const withMedia = (hash: string, mediaId = 77) =>
      JSON.stringify({ postId: 100, mediaId, imageHash: hash });

    it('sets the description of the picture on the media item, and goes on when the site refuses it', async () => {
      const described = story({
        image: {
          data: Buffer.from('image-bytes'),
          mimeType: 'image/jpeg',
          fileName: 'story-2026-001.jpg',
          hash: 'hash-2',
          altText: 'A flooded street',
        },
      });
      await publisher.publish(described, null);
      expect(client.setMediaAltText).toHaveBeenCalledWith(
        77,
        'A flooded street',
      );

      client.setMediaAltText.mockRejectedValue(new WordPressError('No', 400));
      await expect(publisher.publish(described, null)).resolves.toBeDefined();
    });

    it('does not set a description when nobody wrote one', async () => {
      await publisher.publish(story(), null);
      expect(client.setMediaAltText).not.toHaveBeenCalled();
    });

    it('uploads the picture to the media library and makes it the featured image', async () => {
      await publisher.publish(story(), null);

      expect(client.uploadMedia).toHaveBeenCalledWith(
        Buffer.from('image-bytes'),
        'story-2026-001.jpg',
        'image/jpeg',
      );
      expect(sent().featured_media).toBe(77);
    });

    it('uploads before the post is written, so the post never points at nothing', async () => {
      const order: string[] = [];
      client.uploadMedia.mockImplementation(async () => {
        order.push('upload');
        return { id: 77 };
      });
      client.createPost.mockImplementation(async () => {
        order.push('post');
        return post(100);
      });
      await publisher.publish(story(), null);
      expect(order).toEqual(['upload', 'post']);
    });

    it('does not send the picture again when it is the one sent last time', async () => {
      const item = await publisher.publish(story(), withMedia('hash-1', 42));
      expect(client.uploadMedia).not.toHaveBeenCalled();
      expect(sent().featured_media).toBe(42);
      expect(JSON.parse(item.reference)).toEqual({
        postId: 100,
        mediaId: 42,
        imageHash: 'hash-1',
      });
    });

    it('sends a changed picture and remembers the new media item', async () => {
      const item = await publisher.publish(
        story({ image: { ...story().image, hash: 'hash-2' } }),
        withMedia('hash-1', 42),
      );
      expect(client.uploadMedia).toHaveBeenCalledTimes(1);
      expect(JSON.parse(item.reference)).toMatchObject({
        mediaId: 77,
        imageHash: 'hash-2',
      });
    });

    it('sends the picture for a reference that does not know one yet', async () => {
      await publisher.publish(story(), referenceOf(100));
      expect(client.uploadMedia).toHaveBeenCalledTimes(1);
    });

    it('publishes without a picture, and without a featured image, when there is none to send', async () => {
      const item = await publisher.publish(story({ image: null }), null);
      expect(client.uploadMedia).not.toHaveBeenCalled();
      expect(sent()).not.toHaveProperty('featured_media');
      expect(JSON.parse(item.reference)).toEqual({ postId: 100 });
    });

    it('fails, to be tried again, without writing the post when the upload fails', async () => {
      client.uploadMedia.mockRejectedValue(new WordPressError('Busy', 503));
      await expect(publisher.publish(story(), null)).rejects.toMatchObject({
        retryable: true,
      });
      expect(client.createPost).not.toHaveBeenCalled();
      expect(client.updatePost).not.toHaveBeenCalled();
    });
  });

  describe('a story that was imported from Meedan Check', () => {
    const imported = () => story({ legacyId: '555123' });
    const byField = (
      ...answers: Record<string, ReturnType<typeof post> | null>[]
    ) =>
      client.findPostByField.mockImplementation(async (field: string) => {
        for (const answer of answers) if (field in answer) return answer[field];
        return null;
      });

    it('looks for the story ID first, and only then for the Meedan check ID', async () => {
      await publisher.publish(imported(), null);
      expect(client.findPostByField.mock.calls).toEqual([
        ['story_id', 'STORY-2026-001'],
        ['check_id', '555123'],
      ]);
    });

    it('updates the post that Meedan-era publishing made, found by the check ID, and does not create another', async () => {
      byField({ check_id: post(55, 'publish') });
      const item = await publisher.publish(imported(), null);

      expect(client.createPost).not.toHaveBeenCalled();
      expect(client.updatePost).toHaveBeenCalledWith(55, expect.any(Object));
      expect(JSON.parse(item.reference)).toMatchObject({ postId: 55 });
    });

    it('puts the story ID on that post, so that next time it is found by it', async () => {
      byField({ check_id: post(55) });
      await publisher.publish(imported(), null);
      expect(client.updatePost.mock.calls[0][1].fields.story_id).toBe(
        'STORY-2026-001',
      );
    });

    it('writes the check ID too, the same number, since the story has one', async () => {
      byField({ check_id: post(55) });
      await publisher.publish(imported(), null);
      const { fields } = client.updatePost.mock.calls[0][1];
      expect(fields.check_id).toBe('555123');
    });

    it('prefers the post that already carries the story ID, and then does not search by check ID', async () => {
      byField({ story_id: post(88) }, { check_id: post(55) });
      await publisher.publish(imported(), null);
      expect(client.updatePost).toHaveBeenCalledWith(88, expect.any(Object));
      expect(client.findPostByField).toHaveBeenCalledTimes(1);
    });

    it('brings back a Meedan-era post that is in the trash', async () => {
      byField({ check_id: post(55, 'trash') });
      await publisher.publish(imported(), null);
      expect(client.updatePost.mock.calls[0][1].status).toBe('publish');
    });

    it('creates the post when neither ID finds one', async () => {
      await publisher.publish(imported(), null);
      expect(client.createPost).toHaveBeenCalledTimes(1);
      expect(client.createPost.mock.calls[0][0].fields.story_id).toBe(
        'STORY-2026-001',
      );
    });

    it('does not search at all when the bridge is told which post it is', async () => {
      await publisher.publish(imported(), referenceOf(100));
      expect(client.findPostByField).not.toHaveBeenCalled();
    });

    it('never searches by check ID, nor writes it, for a story that has none', async () => {
      await publisher.publish(story(), null);
      expect(client.createPost.mock.calls[0][0].fields).not.toHaveProperty(
        'check_id',
      );
      expect(client.findPostByField.mock.calls.map(([field]) => field)).toEqual(
        ['story_id'],
      );
    });

    it('gives a failed search the same treatment as any other failure', async () => {
      client.findPostByField.mockRejectedValue(new WordPressError('Down', 503));
      await expect(publisher.publish(imported(), null)).rejects.toMatchObject({
        retryable: true,
      });
    });
  });

  describe('publishing again', () => {
    it('updates the post it remembers, in full, without searching', async () => {
      await publisher.publish(story(), referenceOf(100));
      expect(client.findPostByField).not.toHaveBeenCalled();
      expect(client.createPost).not.toHaveBeenCalled();
      expect(client.updatePost).toHaveBeenCalledWith(
        100,
        expect.objectContaining({
          status: 'publish',
          fields: expect.any(Object),
        }),
      );
    });

    it('sends the story ID in the post every time, so the post can always be found by it', async () => {
      await publisher.publish(story(), referenceOf(100));
      expect(client.updatePost.mock.calls[0][1].fields.story_id).toBe(
        'STORY-2026-001',
      );
    });

    it('creates the post again if it was deleted on the WordPress side', async () => {
      client.updatePost.mockRejectedValue(
        new WordPressError('Invalid post ID.', 404, 'rest_post_invalid_id'),
      );
      const item = await publisher.publish(story(), referenceOf(100));
      expect(client.createPost).toHaveBeenCalledTimes(1);
      expect(JSON.parse(item.reference).postId).toBe(100);
    });

    it('treats an unreadable reference as none and looks for the post', async () => {
      await publisher.publish(story(), 'garbage');
      expect(client.findPostByField).toHaveBeenCalled();
    });
  });

  describe('the verdict and the tags', () => {
    it('uses the category with the verdict name, ignoring case, spaces and HTML entities', async () => {
      client.listCategories.mockResolvedValue([
        { id: 1, name: 'True' },
        { id: 2, name: '  false ' },
      ]);
      await publisher.publish(story(), null);
      expect(client.createCategory).not.toHaveBeenCalled();
      expect(sent().categories).toEqual([2]);

      client.listCategories.mockResolvedValue([
        { id: 9, name: 'Half &amp; Half' },
      ]);
      client.createPost.mockClear();
      await publisher.publish(story({ verdict: 'half & half' }), null);
      expect(client.createCategory).not.toHaveBeenCalled();
      expect(client.createPost.mock.calls[0][0].categories).toEqual([9]);
    });

    it('creates the verdict category when the site does not have it', async () => {
      await publisher.publish(story(), null);
      expect(client.createCategory).toHaveBeenCalledWith('False');
      expect(sent().categories).toEqual([20]);
    });

    it('sends no category and asks for none when the story has no verdict', async () => {
      await publisher.publish(story({ verdict: null }), null);
      expect(client.listCategories).not.toHaveBeenCalled();
      expect(sent().categories).toEqual([]);
      expect(sent().fields.factchecking_status).toBe('');
    });

    it('uses existing tags by exact name and creates the others', async () => {
      client.searchTags.mockImplementation(async (name: string) =>
        name === 'water'
          ? [
              { id: 5, name: 'Waterfall' },
              { id: 6, name: 'Water' },
            ]
          : [],
      );
      await publisher.publish(story({ tags: ['water', 'health'] }), null);
      expect(client.createTag).toHaveBeenCalledTimes(1);
      expect(client.createTag).toHaveBeenCalledWith('health');
      expect(sent().tags).toEqual([6, 50]);
    });
  });

  describe('taking a story off', () => {
    it('moves the post to the trash', async () => {
      await publisher.unpublish(referenceOf(100), 'Source retracted');
      expect(client.trashPost).toHaveBeenCalledWith(100);
    });

    it('cannot take down a story whose reference holds only files sent before a failure', async () => {
      await expect(
        publisher.unpublish(JSON.stringify({ mediaId: 77 }), 'x'),
      ).rejects.toMatchObject({
        retryable: false,
        message: expect.stringMatching(/no WordPress post/),
      });
      expect(client.trashPost).not.toHaveBeenCalled();
    });

    it('cannot take down a story it has no post for', async () => {
      await expect(publisher.unpublish('', 'x')).rejects.toMatchObject({
        retryable: false,
        message: expect.stringMatching(/no WordPress post/),
      });
      expect(client.trashPost).not.toHaveBeenCalled();
    });
  });

  describe('when WordPress goes wrong', () => {
    it.each([
      [
        'unreachable',
        new WordPressError(
          'WordPress could not be reached: fetch failed',
          null,
        ),
        true,
      ],
      ['busy', new WordPressError('Slow down', 429), true],
      ['broken', new WordPressError('Internal error', 500), true],
      [
        'refusing the login',
        new WordPressError('Sorry, you are not allowed', 401),
        false,
      ],
      [
        'refusing the request',
        new WordPressError('Invalid parameter', 400),
        false,
      ],
    ])(
      'tells whether to try again when WordPress is %s',
      async (_name, failure, retryable) => {
        client.currentUser.mockRejectedValue(failure);
        const error = await publisher.publish(story(), null).catch((e) => e);
        expect(error).toBeInstanceOf(PublishingError);
        expect(error.retryable).toBe(retryable);
        expect(error.message).toContain(failure.message);
      },
    );

    it('also does so when taking a story off', async () => {
      client.trashPost.mockRejectedValue(new WordPressError('Down', 503));
      const error = await publisher
        .unpublish(referenceOf(1), 'x')
        .catch((e) => e);
      expect(error).toMatchObject({ retryable: true });
    });

    it('does not hide a mistake of our own as a publishing error', async () => {
      client.currentUser.mockRejectedValue(new TypeError('a bug'));
      await expect(publisher.publish(story(), null)).rejects.toThrow(TypeError);
    });
  });

  describe('the pictures of the justification', () => {
    const picture = (id: string, over: Partial<PublishableTextImage> = {}) => ({
      id,
      address: `/stories/s1/text-images/${id}`,
      alt: `Picture ${id}`,
      load: jest.fn(async () => ({
        data: Buffer.from(id),
        mimeType: 'image/png',
        fileName: `story-2026-001-text-${id}.png`,
      })),
      ...over,
    });
    const withPictures = (...ids: string[]) =>
      story({
        ratingJustification: ids
          .map((id) => `<img src="/stories/s1/text-images/${id}" alt="${id}">`)
          .join('<p>and</p>'),
        textImages: ids.map((id) => picture(id)),
      });

    beforeEach(() => {
      let next = 300;
      client.uploadMedia.mockImplementation(
        async (_data: Buffer, name: string) => ({
          id: next++,
          source_url: `https://site.example/uploads/${name}`,
        }),
      );
      client.mediaAddress = jest.fn().mockResolvedValue(null);
    });

    it('sends each picture and puts the address of the site in the text', async () => {
      const item = await publisher.publish(withPictures('a', 'b'), null);
      const text = sent().fields.rating_justification;
      expect(text).toContain(
        'src="https://site.example/uploads/story-2026-001-text-a.png"',
      );
      expect(text).toContain(
        'src="https://site.example/uploads/story-2026-001-text-b.png"',
      );
      expect(text).not.toContain('/text-images/');
      expect(client.setMediaAltText).toHaveBeenCalledWith(301, 'Picture a');
      expect(JSON.parse(item.reference).textImages).toEqual({
        a: {
          mediaId: 301,
          url: 'https://site.example/uploads/story-2026-001-text-a.png',
        },
        b: {
          mediaId: 302,
          url: 'https://site.example/uploads/story-2026-001-text-b.png',
        },
      });
    });

    it('does not send a picture again, only a new one', async () => {
      const first = await publisher.publish(withPictures('a'), null);
      client.uploadMedia.mockClear();
      const again = withPictures('a', 'c');
      await publisher.publish(again, first.reference);
      expect(again.textImages[0].load).not.toHaveBeenCalled();
      expect(client.uploadMedia).toHaveBeenCalledTimes(1);
      expect(
        client.updatePost.mock.calls[0][1].fields.rating_justification,
      ).toContain('story-2026-001-text-a.png');
    });

    it('fails the publication and names the picture when the site refuses it', async () => {
      // The first upload is the picture of the story
      client.uploadMedia
        .mockResolvedValueOnce({ id: 1 })
        .mockRejectedValueOnce(new WordPressError('Too large', 413));
      await expect(publisher.publish(withPictures('a'), null)).rejects.toThrow(
        /refused picture 1 of the justification \(413\)/,
      );
      expect(client.createPost).not.toHaveBeenCalled();
    });

    it('keeps the reference as it was for a story with no pictures', async () => {
      const item = await publisher.publish(story(), null);
      expect(JSON.parse(item.reference)).not.toHaveProperty('textImages');
    });
  });

  describe('the files of the references', () => {
    const evidence = (
      number: number,
      id: string,
      over: Partial<PublishableEvidenceFile> = {},
    ): PublishableEvidenceFile => ({
      number,
      id,
      title: `Reference ${number}`,
      link: 'https://example.org/source',
      kind: 'image',
      mimeType: 'image/jpeg',
      hash: `hash-${id}`,
      fileName: `story-2026-001-evidence-${number}.jpg`,
      load: jest.fn(async () => Buffer.from(`bytes-${id}`)),
      ...over,
    });

    beforeEach(() => {
      let next = 200;
      client.uploadMedia.mockImplementation(
        async (_data: Buffer, name: string) => ({
          id: next++,
          source_url: `https://site.example/uploads/${name}`,
        }),
      );
      client.mediaAddress = jest.fn().mockResolvedValue(null);
    });

    it('sends each file once, shows it under the evidence, and keeps what the site gave back', async () => {
      const photo = evidence(1, 'a');
      const clip = evidence(2, 'b', {
        kind: 'video',
        mimeType: 'video/mp4',
        fileName: 'story-2026-001-evidence-2.mp4',
      });
      const item = await publisher.publish(
        story({ evidenceFiles: [photo, clip] }),
        null,
      );

      // The picture of the story is one upload, the two files are two more
      const names = client.uploadMedia.mock.calls.map((call) => call[1]);
      expect(names).toEqual([
        'story-2026-001.jpg',
        'story-2026-001-evidence-1.jpg',
        'story-2026-001-evidence-2.mp4',
      ]);
      expect(client.uploadMedia.mock.calls[2][2]).toBe('video/mp4');
      // What each file shows in words is its title
      expect(client.setMediaAltText).toHaveBeenCalledWith(201, 'Reference 1');
      const text = sent().fields.evidence_and_references;
      expect(text).toContain(
        'https://site.example/uploads/story-2026-001-evidence-1.jpg',
      );
      expect(text).toContain('<video controls');
      expect(JSON.parse(item.reference).evidence).toEqual({
        a: {
          mediaId: 201,
          hash: 'hash-a',
          url: 'https://site.example/uploads/story-2026-001-evidence-1.jpg',
        },
        b: {
          mediaId: 202,
          hash: 'hash-b',
          url: 'https://site.example/uploads/story-2026-001-evidence-2.mp4',
        },
      });
    });

    it('does not read or send a file that did not change, and still shows it', async () => {
      const first = await publisher.publish(
        story({ evidenceFiles: [evidence(1, 'a')] }),
        null,
      );
      client.uploadMedia.mockClear();
      const again = evidence(1, 'a');
      await publisher.publish(
        story({ evidenceFiles: [again] }),
        first.reference,
      );

      expect(again.load).not.toHaveBeenCalled();
      expect(client.uploadMedia).not.toHaveBeenCalled();
      expect(
        client.updatePost.mock.calls[0][1].fields.evidence_and_references,
      ).toContain('story-2026-001-evidence-1.jpg');
    });

    it('sends a new file and a replaced one, and only those', async () => {
      const first = await publisher.publish(
        story({ evidenceFiles: [evidence(1, 'a'), evidence(2, 'b')] }),
        null,
      );
      client.uploadMedia.mockClear();
      const kept = evidence(1, 'a');
      const replaced = evidence(2, 'b', { hash: 'a-new-file' });
      const added = evidence(3, 'c');
      await publisher.publish(
        story({ evidenceFiles: [kept, replaced, added] }),
        first.reference,
      );
      expect(kept.load).not.toHaveBeenCalled();
      expect(replaced.load).toHaveBeenCalledTimes(1);
      expect(added.load).toHaveBeenCalledTimes(1);
      expect(client.uploadMedia).toHaveBeenCalledTimes(2);
    });

    it('sends nothing for the files of a story that has none, and keeps the reference as it was', async () => {
      const item = await publisher.publish(story(), null);
      expect(JSON.parse(item.reference)).not.toHaveProperty('evidence');
      expect(sent().fields.evidence_and_references).toBe('');
    });

    it.each([
      [
        413,
        false,
        /refused the file of reference \[2\] \(Reference 2\) \(413\)/,
      ],
      [
        503,
        true,
        /refused the file of reference \[2\] \(Reference 2\) \(503\)/,
      ],
    ])(
      'fails with a message that names the reference when the site answers %i, and writes no post',
      async (status, retryable, message) => {
        client.uploadMedia.mockImplementation(
          async (_data: Buffer, name: string) => {
            if (name.includes('evidence-2')) {
              throw new WordPressError('Too large', status);
            }
            return { id: 300, source_url: `https://site.example/${name}` };
          },
        );
        const failure = await publisher
          .publish(
            story({ evidenceFiles: [evidence(1, 'a'), evidence(2, 'b')] }),
            null,
          )
          .catch((error) => error);
        expect(failure).toBeInstanceOf(PublishingError);
        expect(failure.message).toMatch(message);
        expect(failure.retryable).toBe(retryable);
        expect(client.createPost).not.toHaveBeenCalled();
      },
    );

    it('hands back the files already sent when a later one fails, and does not send them again on the next attempt', async () => {
      let failBeta = true;
      client.uploadMedia.mockImplementation(
        async (_data: Buffer, name: string) => {
          if (name.includes('evidence-2') && failBeta) {
            throw new WordPressError('Site is busy', 503);
          }
          return {
            id: name.includes('evidence-1')
              ? 301
              : name.includes('evidence-2')
                ? 302
                : 77,
            source_url: `https://site.example/${name}`,
          };
        },
      );
      const files = [evidence(1, 'a'), evidence(2, 'b')];
      // the picture and the first file went; the second failed; there is no post yet
      const failure = await publisher
        .publish(story({ evidenceFiles: files }), null)
        .catch((error) => error);
      expect(failure).toBeInstanceOf(PublishingError);
      const kept = JSON.parse(failure.reference);
      expect(kept).toMatchObject({
        mediaId: 77,
        imageHash: 'hash-1',
        evidence: { a: { mediaId: 301, hash: 'hash-a' } },
      });
      expect(kept.evidence).not.toHaveProperty('b');
      expect(kept).not.toHaveProperty('postId');

      // the next attempt starts from there: only the second file is sent
      client.uploadMedia.mockClear();
      failBeta = false;
      const item = await publisher.publish(
        story({ evidenceFiles: files.map((f) => ({ ...f })) }),
        failure.reference,
      );
      expect(client.uploadMedia).toHaveBeenCalledTimes(1);
      expect(client.uploadMedia.mock.calls[0][1]).toContain('evidence-2');
      expect(JSON.parse(item.reference)).toMatchObject({
        postId: 100,
        evidence: { a: { mediaId: 301 }, b: { mediaId: 302 } },
      });
    });

    it('hands back no reference when this attempt sent nothing, so what was kept stays as it is', async () => {
      client.uploadMedia.mockRejectedValue(
        new WordPressError('Too large', 413),
      );
      const failure = await publisher
        .publish(
          story({ image: null, evidenceFiles: [evidence(1, 'a')] }),
          null,
        )
        .catch((error) => error);
      expect(failure).toBeInstanceOf(PublishingError);
      expect(failure.reference).toBeUndefined();
    });

    it('keeps the post it knows, with what was sent this time, when a later attempt to send it again fails', async () => {
      // the picture was replaced, so it is sent; then the file is refused
      client.uploadMedia
        .mockResolvedValueOnce({ id: 88 })
        .mockRejectedValueOnce(new WordPressError('Too large', 413));
      const failure = await publisher
        .publish(
          story({ evidenceFiles: [evidence(1, 'a')] }),
          JSON.stringify({ postId: 55, mediaId: 77, imageHash: 'old-hash' }),
        )
        .catch((error) => error);
      expect(JSON.parse(failure.reference)).toMatchObject({
        postId: 55,
        mediaId: 88,
        imageHash: 'hash-1',
      });
    });

    it('says it is going on before and after each file, so that a slow publication is not taken for a stuck one', async () => {
      const alive = jest.fn().mockResolvedValue(undefined);
      await publisher.publish(
        story({ evidenceFiles: [evidence(1, 'a'), evidence(2, 'b')] }),
        null,
        { alive },
      );
      // the picture and two files, twice each, and once at the start
      expect(alive.mock.calls.length).toBeGreaterThanOrEqual(7);
    });

    it('goes on when saying so fails', async () => {
      const alive = jest.fn().mockRejectedValue(new Error('database busy'));
      await expect(
        publisher.publish(story({ evidenceFiles: [evidence(1, 'a')] }), null, {
          alive,
        }),
      ).resolves.toMatchObject({ url: 'https://example.org/p/100' });
    });

    it('says the site could not be reached, naming the reference', async () => {
      client.uploadMedia.mockImplementation(
        async (_data: Buffer, name: string) => {
          if (name.includes('evidence')) {
            throw new WordPressError(
              'WordPress could not be reached: no answer within 300 seconds',
              null,
            );
          }
          return { id: 300, source_url: `https://site.example/${name}` };
        },
      );
      await expect(
        publisher.publish(story({ evidenceFiles: [evidence(4, 'd')] }), null),
      ).rejects.toMatchObject({
        retryable: true,
        message: expect.stringContaining(
          'The file of reference [4] (Reference 4) could not be sent',
        ),
      });
    });

    it('lets a file that cannot be read fail the publication with its own message', async () => {
      const broken = evidence(1, 'a', {
        load: async () => {
          throw new PublishingError(
            'The file of reference [1] is missing',
            false,
          );
        },
      });
      await expect(
        publisher.publish(story({ evidenceFiles: [broken] }), null),
      ).rejects.toMatchObject({
        message: 'The file of reference [1] is missing',
        retryable: false,
      });
    });

    it('asks the site for the address when the upload answer has none, and fails when it has none either', async () => {
      client.uploadMedia.mockResolvedValue({ id: 210 });
      client.mediaAddress.mockResolvedValue(
        'https://site.example/uploads/x.jpg',
      );
      await publisher.publish(
        story({ evidenceFiles: [evidence(1, 'a')] }),
        null,
      );
      expect(client.mediaAddress).toHaveBeenCalledWith(210);

      client.mediaAddress.mockResolvedValue(null);
      client.createPost.mockClear();
      await expect(
        publisher.publish(story({ evidenceFiles: [evidence(1, 'a')] }), null),
      ).rejects.toMatchObject({
        retryable: false,
        message: expect.stringContaining('gave no address'),
      });
    });

    it('still sends the file when the site refuses its description', async () => {
      client.setMediaAltText.mockRejectedValue(new WordPressError('no', 400));
      const item = await publisher.publish(
        story({ evidenceFiles: [evidence(1, 'a')] }),
        null,
      );
      expect(JSON.parse(item.reference).evidence.a.hash).toBe('hash-a');
    });
  });
});
