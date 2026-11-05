import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ArticlePage } from './features/story-workspace/article-preview';
import type { PreviewData } from './features/story-workspace/story-previews';

const data = (over: Partial<PreviewData> = {}): PreviewData => ({
  title: 'Water safety',
  claim: 'The tap water is unsafe',
  summaryHtml: '<p>What the <strong>evidence</strong> shows</p>',
  justificationHtml: '<p>Not supported [1].</p><ul><li>one</li></ul>',
  evidenceHtml: '<p><strong>[1]</strong> Report</p>',
  verdict: {
    id: 'v1',
    name: 'False',
    colour: '#db5454',
    iconUrl: null,
  } as never,
  category: 'Health',
  date: '2026-11-05T10:00:00.000Z',
  imageSrc: null,
  ...over,
});

const page = (
  over: Partial<PreviewData> = {},
  device: 'desktop' | 'mobile' = 'desktop',
) => render(<ArticlePage data={data(over)} device={device} />).container;

describe('The article page preview', () => {
  it('has what the theme prints, in the order it prints it', () => {
    const container = page();
    const words = (container.textContent ?? '').replace(/\s+/g, ' ');
    const order = [
      'False',
      'Health',
      'Water safety',
      'VERIFIED BY THE IVERIFY SYSTEM',
      'November 5, 2026',
      'What the evidence shows',
      'Your voice matters!',
      'CLAIM',
      'The tap water is unsafe',
      'VERDICT AND VERIFICATION PROCESS',
      'Not supported [1].',
      'EVIDENCE AND REFERENCES',
      '[1] Report',
    ].map((text) => words.indexOf(text));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('shows the summary as plain words in the heading, like the theme', () => {
    const container = page();
    const summary = container.querySelector('.article-section.boxed h2');
    expect(summary?.textContent).toBe('What the evidence shows');
    expect(summary?.querySelector('p, strong')).toBeNull();
  });

  it('shows the report as HTML, lists and bold included', () => {
    const container = page();
    const wrapper = container.querySelector(
      '#claim ~ .article-section .article-content-wrapper, .article-content-wrapper',
    );
    expect(wrapper?.querySelector('ul li')?.textContent).toBe('one');
    expect(
      container.querySelectorAll('.article-content-wrapper strong'),
    ).toHaveLength(1);
  });

  it('colours the verdict the way the theme does, by its name, and leaves another name alone', () => {
    expect(page({}).querySelector('.article-status')).toHaveClass('false');
    const true_ = page({
      verdict: { id: 'v', name: 'True', colour: '#0f0' } as never,
    });
    expect(true_.querySelector('.article-status')).toHaveClass('true');
    const spanish = page({
      verdict: { id: 'v', name: 'Engañoso', colour: '#f90' } as never,
    });
    expect(spanish.querySelector('.article-status')).toHaveClass('misleading');
    const harmful = page({
      verdict: { id: 'v', name: 'Harmful', colour: '#000' } as never,
    });
    expect(harmful.querySelector('.article-status')).toHaveClass('harmful');
    const half = page({
      verdict: { id: 'v', name: 'Half True', colour: '#8b3' } as never,
    });
    expect(half.querySelector('.article-status')).toHaveClass('half-true');
    const other = page({
      verdict: { id: 'v', name: 'Satire', colour: '#8b3' } as never,
    });
    expect(other.querySelector('.article-status')?.className).toBe(
      'article-status',
    );
  });

  it('draws the page at the width of a browser window, or of a phone with the phone rules', () => {
    const desktop = page().querySelector('.article-preview') as HTMLElement;
    expect(desktop.style.width).toBe('1280px');
    expect(desktop).not.toHaveClass('is-mobile');
    const mobile = page({}, 'mobile').querySelector(
      '.article-preview',
    ) as HTMLElement;
    expect(mobile.style.width).toBe('390px');
    expect(mobile).toHaveClass('is-mobile');
  });

  it('shows the picture, or the white mark on grey while there is none', () => {
    const without = page();
    expect(without.querySelector('img.article-thumbnail')).toBeNull();
    expect(without.querySelector('.article-thumbnail svg')).not.toBeNull();
    const withPicture = page({ imageSrc: 'blob:picture' });
    expect(withPicture.querySelector('img.article-thumbnail')).toHaveAttribute(
      'src',
      'blob:picture',
    );
  });

  it('leaves out the evidence while there is none, and the category chip while there is no category', () => {
    const container = page({ evidenceHtml: '', category: undefined });
    expect(container.textContent).not.toContain('EVIDENCE AND REFERENCES');
    expect(container.querySelector('.article-category')).toBeNull();
  });

  it('removes scripts and event handlers from the report', () => {
    const container = page({
      justificationHtml:
        '<p onclick="x()">hi<script>alert(1)</script><img src=x onerror=alert(1)></p>',
    });
    expect(container.innerHTML).not.toMatch(
      /script|onclick|onerror|<img src="x/i,
    );
    expect(screen.queryByRole('heading', { name: 'Water safety' })).toBeNull();
  });
});
