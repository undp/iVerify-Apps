import {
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
    client.createPost.mock.calls[0][0] ?? client.updatePost.mock.calls[0][1];
  const referenceOf = (postId: number) => JSON.stringify({ postId });

  beforeEach(() => {
    client = {
      isConfigured: jest.fn().mockReturnValue(true),
      currentUser: jest.fn().mockResolvedValue({ id: 3 }),
      findPostByField: jest.fn().mockResolvedValue(null),
      createPost: jest.fn().mockResolvedValue(post(100)),
      updatePost: jest.fn(async (id: number) => post(id)),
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
      expect(JSON.parse(item.reference)).toEqual({ postId: 100 });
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
      expect(JSON.parse(item.reference)).toEqual({ postId: 55 });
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
});
