import { renderMarkdown } from './markdown';

describe('renderMarkdown', () => {
  it('keeps single line breaks', () => {
    expect(renderMarkdown('first\nsecond')).toBe('<p>first<br />\nsecond</p>');
  });

  it('renders basic formatting', () => {
    expect(renderMarkdown('**bold** *italic* ~~gone~~')).toBe(
      '<p><strong>bold</strong> <em>italic</em> <del>gone</del></p>',
    );
  });

  it('opens markdown links in a new window', () => {
    expect(renderMarkdown('[site](https://example.org/page)')).toBe(
      '<p><a href="https://example.org/page" target="_blank" rel="noopener noreferrer">site</a></p>',
    );
  });

  it('turns bare URLs into links that open in a new window', () => {
    expect(renderMarkdown('see https://example.org/a_b?x=1&y=2 now')).toBe(
      '<p>see <a href="https://example.org/a_b?x=1&amp;y=2" target="_blank" rel="noopener noreferrer">https://example.org/a_b?x=1&amp;y=2</a> now</p>',
    );
  });

  it('keeps a closing bracket outside a bare URL', () => {
    expect(renderMarkdown('(see https://example.org/page)')).toContain(
      '>https://example.org/page</a>)',
    );
  });

  it('renders emoji shortcodes', () => {
    expect(renderMarkdown(':smile: :+1:')).toBe('<p>😄 👍</p>');
  });

  it('renders tables', () => {
    const html = renderMarkdown('| a | b |\n|---|---|\n| 1 | 2 |');
    expect(html).toContain('<table>');
    expect(html).toContain('<th>a</th>');
    expect(html).toContain('<td>2</td>');
  });

  it('escapes raw HTML instead of passing it through', () => {
    const html = renderMarkdown('hello <script>alert(1)</script> <b>x</b>');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('does not inject markup through table header text', () => {
    const html = renderMarkdown(
      '| "><img src=x onerror=alert(1)> |\n|---|\n| 1 |',
    );
    expect(html).not.toContain('<img');
  });
});
