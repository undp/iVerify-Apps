import { describe, expect, it } from 'vitest';
import { isBlankRichText } from './clean-html';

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
