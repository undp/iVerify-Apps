import { PublishableStory } from '../publishing/content-publisher';
import { buildPost, readReference, writeReference } from './wordpress-post';

const story = (
  overrides: Partial<PublishableStory> = {},
): PublishableStory => ({
  storyId: 'STORY-2026-001',
  legacyId: null,
  language: 'en',
  title: 'Water safety',
  subtitle: 'Mostly false',
  claim: 'The tap water is unsafe',
  ratingJustification: 'Tests show **no** contamination',
  evidenceAndReferences: '- [Report](https://example.org/report)',
  tags: ['water'],
  verdict: 'False',
  category: 'Environment and Health',
  image: {
    data: Buffer.from('image-bytes'),
    mimeType: 'image/jpeg',
    fileName: 'story-2026-001.jpg',
    hash: 'hash-1',
    altText: '',
  },
  ...overrides,
});

const context = {
  authorId: 3,
  verdictCategoryId: 12,
  tagIds: [5, 6],
  mediaId: 77,
};

describe('buildPost', () => {
  it('builds the post the theme expects: fields for the fact-check, the verdict as the category', () => {
    expect(buildPost(story(), context)).toEqual({
      format: 'standard',
      status: 'publish',
      comment_status: 'open',
      author: 3,
      title: 'Water safety',
      categories: [12],
      tags: [5, 6],
      featured_media: 77,
      fields: {
        story_id: 'STORY-2026-001',
        factchecking_status: 'False',
        claim: 'The tap water is unsafe',
        subtitle: 'Mostly false',
        rating_justification:
          '<p>Tests show <strong>no</strong> contamination</p>',
        evidence_and_references:
          '<ul>\n<li><a href="https://example.org/report" target="_blank" rel="noopener noreferrer">Report</a></li>\n</ul>',
        toxic: 0,
        category: 'Environment and Health',
      },
    });
  });

  it('leaves out what a story does not have', () => {
    const post = buildPost(
      story({
        verdict: null,
        category: null,
        tags: [],
        subtitle: '',
        evidenceAndReferences: '  ',
      }),
      { ...context, verdictCategoryId: null, tagIds: [] },
    );
    expect(post.categories).toEqual([]);
    expect(post.tags).toEqual([]);
    expect(post.fields).toMatchObject({
      factchecking_status: '',
      category: '',
      subtitle: '',
      evidence_and_references: '',
    });
  });

  it('escapes raw HTML in the texts instead of publishing it', () => {
    const post = buildPost(
      story({
        ratingJustification: 'x <script>alert(1)</script>',
        evidenceAndReferences: '<img src=x onerror=alert(1)>',
      }),
      context,
    );
    expect(post.fields.rating_justification).not.toContain('<script>');
    expect(post.fields.evidence_and_references).not.toContain('<img');
  });

  it('writes check_id with the Meedan number only for a story that has one', () => {
    const { fields } = buildPost(story({ legacyId: '555123' }), context);
    expect(fields.check_id).toBe('555123');
    expect(fields.story_id).toBe('STORY-2026-001');
  });

  it('puts the story ID in its own field and does not write check_id for a story without a Meedan number', () => {
    const { fields } = buildPost(story({ legacyId: null }), context);
    expect(fields.story_id).toBe('STORY-2026-001');
    expect(fields).not.toHaveProperty('check_id');
  });

  it('leaves out the featured image for a post with no picture', () => {
    expect(
      buildPost(story(), { ...context, mediaId: null }),
    ).not.toHaveProperty('featured_media');
  });

  it('uses the uploaded picture as the featured image', () => {
    expect(
      buildPost(story(), { ...context, mediaId: 123 }).featured_media,
    ).toBe(123);
  });

  it('always publishes, so sending a post again brings a trashed one back', () => {
    expect(buildPost(story(), context).status).toBe('publish');
  });
});

describe('the reference to a post', () => {
  it('is written and read back', () => {
    const text = writeReference({ postId: 9 });
    expect(readReference(text)).toEqual({ postId: 9 });
  });

  it.each([
    null,
    '',
    'not json',
    '{}',
    '{"postId":"9"}',
    '{"checkId":1}',
    '[]',
  ])('reads %p as no reference', (text) => {
    expect(readReference(text)).toBeNull();
  });
});
