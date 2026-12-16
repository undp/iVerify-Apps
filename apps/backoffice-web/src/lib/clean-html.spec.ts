import { describe, expect, it } from 'vitest';
import { cleanRichHtml, isBlankRichText } from './clean-html';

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
