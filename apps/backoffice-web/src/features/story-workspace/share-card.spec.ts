import { describe, expect, it } from 'vitest';
import {
  cutLines,
  inkFor,
  layoutText,
  wrapLines,
  type Measure,
} from './share-card';

// Every letter is half as wide as the font is high
const measure: Measure = (text, size) => text.length * size * 0.5;
const fits = (text: string) => text.length * 10;

describe('layout of very long text', () => {
  it('breaks thousands of characters with no spaces quickly, by halving, and loses none', () => {
    let calls = 0;
    const counting = (text: string) => {
      calls += 1;
      return text.length * 10;
    };
    const address = `https://example.org/${'a'.repeat(5000)}`;
    const lines = wrapLines(address, 400, counting);
    expect(lines.join('')).toBe(address);
    expect(lines.every((line) => line.length * 10 <= 400)).toBe(true);
    // walking down from the full length for every line took more than 200,000 measures
    expect(calls).toBeLessThan(5000);
  });

  it('takes no more than the card can ever hold of a very long text', () => {
    const blocks = layoutText(
      {
        headline: 'Headline',
        claim: '',
        finding: 'word '.repeat(100_000),
        labels: { claim: 'The claim', finding: 'What we found' },
      },
      {
        top: 400,
        bottom: 900,
        width: 960,
        headline: 52,
        claim: 29,
        finding: 31,
        gap: 26,
        labelHeight: 32,
      },
      (text, size) => text.length * size * 0.5,
    );
    expect(
      blocks.find((block) => block.kind === 'finding')?.lines.length,
    ).toBeGreaterThan(0);
  });
});

describe('inkFor', () => {
  it('gives black words on the pale verdict colours and white on the dark ones', () => {
    // the default verdicts
    expect(inkFor('#f9a825')).toBe('#10151c'); // unproven
    expect(inkFor('#7cb342')).toBe('#10151c'); // half true
    expect(inkFor('#ef6c00')).toBe('#10151c'); // misleading
    expect(inkFor('#2e7d32')).toBe('#ffffff'); // true
    expect(inkFor('#c62828')).toBe('#ffffff'); // false
    expect(inkFor('#6a1b9a')).toBe('#ffffff'); // harmful
  });

  it('reads short colours and falls back to white for what it cannot read', () => {
    expect(inkFor('#fff')).toBe('#10151c');
    expect(inkFor('#000')).toBe('#ffffff');
    expect(inkFor('red')).toBe('#ffffff');
  });
});

describe('wrapLines', () => {
  it('breaks at the spaces, and keeps the line breaks that were written', () => {
    expect(wrapLines('one two three four', 90, fits)).toEqual([
      'one two',
      'three',
      'four',
    ]);
    expect(wrapLines('first\nsecond', 1000, fits)).toEqual(['first', 'second']);
  });

  it('breaks a word that is wider than the card, so nothing runs off the edge', () => {
    const lines = wrapLines(
      'https://example.org/a-very-long-address',
      100,
      fits,
    );
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.every((line) => fits(line) <= 100)).toBe(true);
    expect(lines.join('')).toBe('https://example.org/a-very-long-address');
  });

  it('never breaks an emoji in half, the card would show a broken sign', () => {
    const lone =
      /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
    const lines = wrapLines('😀'.repeat(40), 90, fits);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.some((line) => lone.test(line))).toBe(false);
    expect(lines.join('')).toBe('😀'.repeat(40));
    const cut = cutLines(lines, 1, 100, fits);
    expect(lone.test(cut[0])).toBe(false);
    expect(cut[0].endsWith('…')).toBe(true);
  });

  it('gives no lines for an empty text', () => {
    expect(wrapLines('   ', 100, fits)).toEqual([]);
  });
});

describe('cutLines', () => {
  it('leaves a text that fits alone', () => {
    expect(cutLines(['a', 'b'], 2, 100, fits)).toEqual(['a', 'b']);
  });

  it('cuts the rest with an ellipsis on the last line kept, which still fits', () => {
    const cut = cutLines(['aaaaaaaaa', 'bbbbbbbbb', 'ccc'], 2, 100, fits);
    expect(cut).toHaveLength(2);
    expect(cut[1].endsWith('…')).toBe(true);
    expect(fits(cut[1])).toBeLessThanOrEqual(100);
  });
});

describe('layoutText', () => {
  const geometry = {
    top: 400,
    bottom: 900,
    width: 960,
    headline: 52,
    claim: 29,
    finding: 31,
    gap: 26,
    labelHeight: 32,
  };
  const labels = { claim: 'The claim', finding: 'What we found' };
  const heightOfAll = (blocks: ReturnType<typeof layoutText>) =>
    blocks.reduce(
      (sum, block) =>
        sum +
        block.lines.length *
          block.size *
          (block.kind === 'headline' ? 1.14 : 1.3) +
        (block.label ? geometry.labelHeight : 0),
      0,
    ) +
    (blocks.length - 1) * geometry.gap;

  it('keeps short texts at their full size, in their order', () => {
    const blocks = layoutText(
      {
        headline: 'No, it is false',
        claim: 'It is true',
        finding: 'It is not',
        labels,
      },
      geometry,
      measure,
    );
    expect(blocks.map((block) => block.kind)).toEqual([
      'headline',
      'claim',
      'finding',
    ]);
    expect(blocks.map((block) => block.size)).toEqual([52, 29, 31]);
    expect(blocks[1].lines).toEqual(['“It is true”']);
    expect(blocks[1].label).toBe('The claim');
  });

  it('makes long texts smaller, down to a floor, and then cuts them, so that they always fit the card', () => {
    const long = 'word '.repeat(300);
    const blocks = layoutText(
      { headline: long, claim: long, finding: long, labels },
      geometry,
      measure,
    );
    expect(heightOfAll(blocks)).toBeLessThanOrEqual(
      geometry.bottom - geometry.top,
    );
    // the floor: nothing smaller than 72% of the normal size
    expect(
      blocks.every(
        (block, i) => block.size >= Math.floor([52, 29, 31][i] * 0.72),
      ),
    ).toBe(true);
    // no part is squeezed to one line while another keeps many: the claim keeps two, the finding three
    expect(
      blocks.find((block) => block.kind === 'claim')?.lines.length,
    ).toBeGreaterThanOrEqual(2);
    expect(
      blocks.find((block) => block.kind === 'finding')?.lines.length,
    ).toBeGreaterThanOrEqual(3);
    // every part is still there, and what was cut ends with an ellipsis
    expect(blocks.every((block) => block.lines.length >= 1)).toBe(true);
    expect(blocks.some((block) => block.lines.at(-1)?.endsWith('…'))).toBe(
      true,
    );
  });

  it('leaves out the claim or the finding when there is none, and keeps the headline', () => {
    const blocks = layoutText(
      { headline: 'Headline', claim: ' ', finding: '', labels },
      geometry,
      measure,
    );
    expect(blocks.map((block) => block.kind)).toEqual(['headline']);
  });

  it('gives more room on the tall card before anything is cut', () => {
    const text = 'word '.repeat(60);
    const square = layoutText(
      { headline: text, claim: text, finding: text, labels },
      geometry,
      measure,
    );
    const tall = layoutText(
      { headline: text, claim: text, finding: text, labels },
      {
        ...geometry,
        bottom: 1700,
        headline: 66,
        claim: 38,
        finding: 40,
        gap: 52,
        labelHeight: 40,
      },
      measure,
    );
    const cutOf = (blocks: typeof square) =>
      blocks.filter((block) => block.lines.at(-1)?.endsWith('…')).length;
    expect(cutOf(tall)).toBeLessThan(cutOf(square));
  });
});
