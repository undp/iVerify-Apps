import { buildPost } from './wordpress-post';
import { looksLikeHtml, plainStoryText, renderStoryText } from './story-text';

describe('looksLikeHtml', () => {
  it.each([
    '<p>Hello</p>',
    '  <h2>Title</h2><p>x</p>',
    '<ul><li>a</li></ul>',
    '<blockquote>q</blockquote>',
    '<ol><li>one</li></ol>',
  ])('takes %p for HTML', (text) => {
    expect(looksLikeHtml(text)).toBe(true);
  });

  it.each([
    'Plain words',
    '# A heading',
    '- a list',
    '**bold** and <b>raw</b>',
    '[link](https://example.org)',
    '',
  ])('takes %p for Markdown or plain text', (text) => {
    expect(looksLikeHtml(text)).toBe(false);
  });
});

describe('renderStoryText', () => {
  it('passes the editor HTML on as it is, not escaped', () => {
    expect(
      renderStoryText(
        '<p>The claim is <strong>not</strong> supported [1].</p>',
      ),
    ).toBe('<p>The claim is <strong>not</strong> supported [1].</p>');
  });

  it('keeps what the editor can write: headings, lists, quotes, underline, strikethrough', () => {
    const html = renderStoryText(
      '<h2>Why</h2><ul><li>one</li></ul><blockquote><p>said</p></blockquote><p><u>under</u> <s>gone</s> <em>it</em> <i>it</i> <b>bold</b></p>',
    );
    expect(html).toContain('<h2>Why</h2>');
    expect(html).toContain('<ul><li>one</li></ul>');
    expect(html).toContain('<blockquote><p>said</p></blockquote>');
    expect(html).toContain('<u>under</u>');
    expect(html).toContain('<del>gone</del>');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<em>it</em> <em>it</em>');
  });

  it('opens every link in a new window and keeps nothing else on it', () => {
    expect(
      renderStoryText(
        '<p><a href="https://example.org/a?x=1&amp;y=2" style="color:red" onclick="x()">site</a></p>',
      ),
    ).toBe(
      '<p><a href="https://example.org/a?x=1&amp;y=2" target="_blank" rel="noopener noreferrer">site</a></p>',
    );
  });

  it('shows a picture it is given, at the address the site has for it, with its words', () => {
    const ours = '/stories/s1/text-images/abc';
    const html = renderStoryText(
      `<p>Before</p><img src="${ours}" alt="A map &quot;here&quot;"><p><img src="https://evil.example/x.png" alt="x">after</p>`,
      { [ours]: 'https://site.example/uploads/map.png' },
    );
    expect(html).toContain(
      '<img src="https://site.example/uploads/map.png" alt="A map &quot;here&quot;" loading="lazy" style="max-width:100%;height:auto"',
    );
    expect(html).not.toContain('evil');
    expect(html.match(/<img/g)).toHaveLength(1);
  });

  it('leaves out a picture it was not given, and reads a text that starts with one as HTML', () => {
    const text = '<img src="/stories/s1/text-images/abc" alt="A map"><p>Words</p>';
    expect(renderStoryText(text)).toBe('<p>Words</p>');
    expect(renderStoryText(text, { constructor: 'x' })).toBe('<p>Words</p>');
  });

  it('removes scripts, event handlers, styles, pictures and unsafe links', () => {
    const html = renderStoryText(
      '<p onclick="x()" style="color:red">hi<script>alert(1)</script><img src=x onerror=alert(1)><iframe src="https://evil.example"></iframe> <a href="javascript:alert(1)">bad</a> <a href="data:text/html;base64,AAAA">worse</a></p>',
    );
    expect(html).not.toMatch(
      /script|onclick|onerror|style|<img|iframe|javascript:|data:/i,
    );
    expect(html).toContain('hi');
    expect(html).toContain('bad');
  });

  it('writes the evidence list of the API as it is', () => {
    const evidence =
      '<p><strong>[1]</strong> Official statement (Document, 2026-10-03) — <a href="https://example.org/statement">https://example.org/statement</a> — No mention</p>';
    const html = renderStoryText(evidence);
    expect(html).toContain('<strong>[1]</strong>');
    expect(html).toContain('href="https://example.org/statement"');
    expect(html).not.toContain('&lt;');
  });

  it('still renders Markdown, and still shows raw HTML inside it as text', () => {
    expect(renderStoryText('Tests show **no** contamination')).toBe(
      '<p>Tests show <strong>no</strong> contamination</p>',
    );
    expect(renderStoryText('x <script>alert(1)</script>')).not.toContain(
      '<script>',
    );
  });

  it('gives nothing for an empty text', () => {
    expect(renderStoryText('  ')).toBe('');
  });
});

describe('plainStoryText', () => {
  it('turns the editor HTML into plain words', () => {
    expect(
      plainStoryText(
        '<p>What the <strong>evidence</strong> shows.</p><p>Second &amp; last.</p>',
      ),
    ).toBe('What the evidence shows. Second & last.');
  });

  it('leaves plain text alone', () => {
    expect(plainStoryText('Mostly false')).toBe('Mostly false');
  });
});

describe('the post of a story written in the editor', () => {
  const story = {
    storyId: 'STORY-2026-001',
    legacyId: null,
    language: 'en',
    title: 'Water safety',
    subtitle: '<p>What the evidence shows</p>',
    claim: 'The tap water is unsafe',
    ratingJustification: '<p>Not supported [1].</p>',
    evidenceAndReferences: '<p><strong>[1]</strong> Report</p>',
    tags: [],
    verdict: 'False',
    category: 'Health',
    image: null,
    evidenceFiles: [],
    textImages: [],
  };
  const context = {
    authorId: 1,
    verdictCategoryId: 2,
    tagIds: [],
    mediaId: null,
  };

  it('sends the verdict and references as HTML the theme can print, and the summary as plain words', () => {
    const { fields } = buildPost(story as never, context);
    expect(fields.rating_justification).toBe('<p>Not supported [1].</p>');
    expect(fields.evidence_and_references).toBe(
      '<p><strong>[1]</strong> Report</p>',
    );
    expect(fields.subtitle).toBe('What the evidence shows');
  });
});
