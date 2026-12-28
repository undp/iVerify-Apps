import { describe, expect, it } from 'vitest';
import {
  cleanRichHtml,
  isBlankRichText,
  plainText,
  richTextToText,
} from './clean-html';

describe('isBlankRichText', () => {
  it('is true for what the editor leaves behind when nothing is written', () => {
    for (const blank of [
      '',
      '   ',
      '<p></p>',
      '<p><br></p>',
      '<p>&nbsp;</p>',
      '<p>&#xA0;</p>',
      '<p>&ensp;&emsp;</p>',
      '<p>\u200b</p>',
      '<h2></h2><ul><li></li></ul>',
      null,
      undefined,
    ]) {
      expect(isBlankRichText(blank)).toBe(true);
    }
  });

  it('is false as soon as there is a word, a number or a symbol', () => {
    expect(isBlankRichText('<p>a</p>')).toBe(false);
    expect(isBlankRichText('0')).toBe(false);
    expect(isBlankRichText('<p><strong>?</strong></p>')).toBe(false);
  });
});

describe('richTextToText', () => {
  it('gives the characters the editor writes as entities, and no gap where a tag is inside a word', () => {
    expect(
      richTextToText('<p>Tom &amp; Jerry &lt;3 &quot;quoted&quot;</p>'),
    ).toBe('Tom & Jerry <3 "quoted"');
    expect(
      richTextToText(
        '<p><em>un</em>believable, said <strong>Ann</strong>!</p>',
      ),
    ).toBe('unbelievable, said Ann!');
    expect(richTextToText('<p>a&nbsp;&nbsp;b</p>')).toBe('a b');
  });

  it('starts a new line for each paragraph, list item and line break, and never runs two together', () => {
    expect(
      richTextToText(
        '<p>One.</p><p>Two<br>three</p><ul><li>four</li><li>five</li></ul>',
      ),
    ).toBe('One.\nTwo\nthree\nfour\nfive');
  });

  it('is empty for an empty text, and does not run scripts or load pictures', () => {
    expect(richTextToText('')).toBe('');
    expect(richTextToText('<p> </p>')).toBe('');
    expect(
      richTextToText(
        '<p>safe<img src="x" onerror="globalThis.hit = 1"><script>globalThis.hit = 1</script></p>',
      ),
    ).toBe('safe');
    expect((globalThis as { hit?: number }).hit).toBeUndefined();
  });
});

describe('plainText', () => {
  it('is the text on one line, with entities as the characters they stand for and no gap inside a word', () => {
    expect(
      plainText(
        '<p>Tom &amp; Jerry <strong>said</strong> <em>un</em>believable</p><p>Second<br>line</p>',
      ),
    ).toBe('Tom & Jerry said unbelievable Second line');
    expect(plainText('')).toBe('');
  });
});

describe('cleanRichHtml and the pictures of a text', () => {
  const address = `/stories/s9/text-images/${'a'.repeat(32)}`;

  it('draws a picture the API keeps from the local address it is given, never from the API itself', () => {
    const html = `<p>Before</p><img src="${address}" alt="A map" onerror="x()">`;
    expect(cleanRichHtml(html, { [address]: 'blob:map' })).toBe(
      '<p>Before</p><img src="blob:map" alt="A map">',
    );
    // Not loaded yet: the words, and nothing for the browser to ask for without the sign-in
    expect(cleanRichHtml(html)).toBe('<p>Before</p><img alt="A map">');
  });

  it('removes every other picture, and keeps no link to a path of this app', () => {
    for (const src of [
      'https://example.org/x.png',
      'data:image/png;base64,AAAA',
      '/stories/s9/image',
      'x',
    ]) {
      expect(cleanRichHtml(`<p>a<img src="${src}" alt="b"></p>`)).toBe(
        '<p>a</p>',
      );
    }
    expect(cleanRichHtml(`<a href="${address}">c</a>`)).toBe('<a>c</a>');
    expect(cleanRichHtml('<a href="https://example.org">c</a>')).toBe(
      '<a href="https://example.org">c</a>',
    );
  });
});
