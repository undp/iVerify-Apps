import {
  PublishableEvidenceFile,
  PublishableStory,
} from '../publishing/content-publisher';
import {
  buildPost,
  evidenceFilesHtml,
  readReference,
  writeReference,
} from './wordpress-post';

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
  evidenceFiles: [],
  textImages: [],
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

describe('the files of the references on the post', () => {
  const file = (over: Partial<PublishableEvidenceFile> = {}) => ({
    number: 2,
    id: 'b',
    title: 'Flood at the market',
    link: 'https://example.org/source?a=1&b=2',
    kind: 'image' as const,
    mimeType: 'image/jpeg',
    hash: 'h',
    fileName: 'story-2026-001-evidence-2.jpg',
    load: async () => Buffer.from('x'),
    ...over,
  });

  it('shows an image as a picture and a video with a player, each with the number, the title and the source', () => {
    const html = evidenceFilesHtml(
      [file(), file({ number: 3, id: 'c', kind: 'video', link: '' })],
      { b: 'https://site.example/u/a.jpg', c: 'https://site.example/u/b.mp4' },
    );
    expect(html).toContain(
      '<img src="https://site.example/u/a.jpg" alt="[2] Flood at the market" loading="lazy">',
    );
    expect(html).toContain(
      '<video controls preload="metadata" src="https://site.example/u/b.mp4"',
    );
    expect(html).toContain(
      '<figcaption><strong>[2]</strong> Flood at the market — <a href="https://example.org/source?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">https://example.org/source?a=1&amp;b=2</a></figcaption>',
    );
    // A reference with no source link has no link in its caption
    expect(html).toContain(
      '<figcaption><strong>[3]</strong> Flood at the market</figcaption>',
    );
  });

  it('shows a recording with a player and a PDF as a link, each with its caption', () => {
    const html = evidenceFilesHtml(
      [
        file({ id: 'a', number: 1, kind: 'audio', title: 'Voice "note"' }),
        file({ id: 'd', number: 2, kind: 'document', link: '' }),
      ],
      { a: 'https://site.example/u/a.ogg', d: 'https://site.example/u/d.pdf' },
    );
    expect(html).toContain(
      '<figure class="evidence-file evidence-audio"><audio controls preload="metadata" src="https://site.example/u/a.ogg" aria-label="[1] Voice &quot;note&quot;"></audio>',
    );
    expect(html).toContain(
      '<figure class="evidence-file evidence-document"><a class="evidence-document-link" href="https://site.example/u/d.pdf" target="_blank" rel="noopener noreferrer" aria-label="Open the PDF: [2] Flood at the market">Open the PDF</a><figcaption><strong>[2]</strong> Flood at the market</figcaption></figure>',
    );
    expect(html).not.toContain('<img');
  });

  it('escapes what a person wrote, so it cannot become markup', () => {
    const html = evidenceFilesHtml(
      [file({ title: '"><script>alert(1)</script>' })],
      { b: 'https://site.example/u/a.jpg' },
    );
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('leaves out a file the site has no address for', () => {
    expect(evidenceFilesHtml([file()], {})).toBe('');
  });

  it('comes after the evidence text, which is still cleaned of pictures', () => {
    const { fields } = buildPost(
      story({
        evidenceAndReferences: '<p>Report <img src="https://evil/x.png"></p>',
        evidenceFiles: [file()],
      }),
      { ...context, evidenceMedia: { b: 'https://site.example/u/a.jpg' } },
    );
    const text = fields.evidence_and_references;
    expect(text.indexOf('<p>Report')).toBe(0);
    expect(text).not.toContain('evil');
    expect(text.indexOf('<figure')).toBeGreaterThan(text.indexOf('</p>'));
  });

  it('leaves the evidence text as it was for a story with no files', () => {
    expect(
      buildPost(story({ evidenceAndReferences: '' }), context).fields
        .evidence_and_references,
    ).toBe('');
  });
});
