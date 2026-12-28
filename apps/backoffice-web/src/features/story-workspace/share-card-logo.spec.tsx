import { describe, expect, it } from 'vitest';
import { logoMarkup } from './share-card-logo';

describe('the logo on the share card', () => {
  it('has its colours written in, since a picture drawn on a canvas has no theme classes', async () => {
    const svg = await logoMarkup();
    expect(svg).toMatch(/^<svg /);
    // If the logo's class names change, this fails instead of the card drawing a black logo
    expect(svg).not.toMatch(/class="fill-/);
    expect(svg).toContain('fill="#0385ca"');
    expect(svg).toContain('fill="#083a7e"');
    expect(svg).toContain('fill="#ffffff"');
  });
});
