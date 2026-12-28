import { textImageAddress, textImageKey, textImagesIn } from './text-images';

const STORY = '11111111-1111-4111-8111-111111111111';
const A = 'a'.repeat(32);
const B = 'b'.repeat(32);
const img = (src: string, alt = 'A map') => `<img src="${src}" alt="${alt}">`;

describe('the pictures of a story text', () => {
  it('finds the pictures of this story, once each, in the order they appear', () => {
    const html = [
      '<p>Before</p>',
      img(textImageAddress(STORY, B), 'The &quot;second&quot; > first'),
      img(textImageAddress(STORY, A)),
      img(textImageAddress(STORY, B), 'again'),
    ].join('');
    expect(textImagesIn(html, STORY)).toEqual([
      {
        id: B,
        address: textImageAddress(STORY, B),
        alt: 'The "second" > first',
      },
      { id: A, address: textImageAddress(STORY, A), alt: 'A map' },
    ]);
  });

  it('leaves out pictures from anywhere else, and anything that only looks like an address', () => {
    const html = [
      img('https://example.org/x.png'),
      img('data:image/png;base64,AAAA'),
      img(textImageAddress('22222222-2222-4222-8222-222222222222', A)),
      img(`${textImageAddress(STORY, A)}/../../secret`),
      img(textImageAddress(STORY, 'short')),
      `<a href="${textImageAddress(STORY, A)}">not a picture</a>`,
    ].join('');
    expect(textImagesIn(html, STORY)).toEqual([]);
  });

  it('keeps them under the story they belong to', () => {
    expect(textImageKey('STORY-2026-001', A)).toBe(
      `stories/story-2026-001/text/${A}`,
    );
  });
});
