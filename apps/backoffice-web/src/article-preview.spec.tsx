import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useProtectedFile } from './api/protected-file';
import { ArticlePage } from './features/story-workspace/article-preview';
import type { PreviewData } from './features/story-workspace/story-previews';

// The files are kept behind the sign-in; here they arrive at once, as a local address made from the file's own
vi.mock('./api/protected-file', () => ({
  useProtectedFile: vi.fn((address: string | null) =>
    address ? { url: `blob:${address}`, type: '', size: 0 } : null,
  ),
  // Every picture of a text is there at once, at a local address made from its own
  useTextPictures: (html: string) =>
    Object.fromEntries(
      (html.match(/\/stories\/[\w-]+\/text-images\/[a-f0-9]{32}/g) ?? []).map(
        (address) => [address, `blob:${address}`],
      ),
    ),
}));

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

  describe('the files of the references', () => {
    const files = [
      {
        number: 1,
        title: 'Flood at the market',
        link: 'https://example.org/source',
        kind: 'image' as const,
        url: '/stories/s1/evidence/a',
      },
      {
        number: 3,
        title: 'Clip of the water level',
        link: '',
        kind: 'video' as const,
        url: '/stories/s1/evidence/c',
      },
    ];

    it('shows an image as a picture and a video with a player, after the evidence text, with the number, title and source', () => {
      const container = page({ evidenceFiles: files });
      fireEvent.click(screen.getByRole('button', { name: /Play video/ }));
      const section = [...container.querySelectorAll('.article-section')].find(
        (item) => item.textContent?.includes('EVIDENCE AND REFERENCES'),
      ) as HTMLElement;
      const picture = section.querySelector('figure.evidence-image img');
      expect(picture).toHaveAttribute('src', 'blob:/stories/s1/evidence/a');
      expect(picture).toHaveAttribute('alt', '[1] Flood at the market');
      const video = section.querySelector('figure.evidence-video video');
      expect(video).toHaveAttribute('src', 'blob:/stories/s1/evidence/c');
      expect(video).toHaveAttribute('controls');
      expect(section.querySelector('figure a')).toHaveAttribute(
        'href',
        'https://example.org/source',
      );
      const captions = [...section.querySelectorAll('figcaption')].map(
        (item) => item.textContent,
      );
      expect(captions).toEqual([
        '[1] Flood at the market — https://example.org/source',
        '[3] Clip of the water level',
      ]);
      // They come after the text of the evidence
      const text = section.textContent ?? '';
      expect(text.indexOf('Report')).toBeLessThan(text.indexOf('[1] Flood'));
    });

    it('fetches a photo at once but a video only when it is played', () => {
      const asked = vi.mocked(useProtectedFile);
      asked.mockClear();
      const container = page({ evidenceFiles: files });
      const addresses = () => asked.mock.calls.map(([address]) => address);
      expect(addresses()).toContain('/stories/s1/evidence/a');
      expect(addresses()).not.toContain('/stories/s1/evidence/c');
      expect(container.querySelector('video')).toBeNull();
      const play = screen.getByRole('button', {
        name: 'Play video: [3] Clip of the water level',
      });
      fireEvent.click(play);
      expect(addresses()).toContain('/stories/s1/evidence/c');
      expect(container.querySelector('video')).toHaveAttribute(
        'src',
        'blob:/stories/s1/evidence/c',
      );
    });

    it('shows a recording with a player once it is asked for, and a PDF as a link', () => {
      const asked = vi.mocked(useProtectedFile);
      asked.mockClear();
      const container = page({
        evidenceFiles: [
          {
            number: 1,
            title: 'Voice note',
            link: '',
            kind: 'audio' as const,
            url: '/stories/s1/evidence/n',
          },
          {
            number: 2,
            title: 'Official report',
            link: '',
            kind: 'document' as const,
            url: '/stories/s1/evidence/r',
          },
        ],
      });
      const addresses = () => asked.mock.calls.map(([address]) => address);
      expect(addresses()).not.toContain('/stories/s1/evidence/n');
      expect(
        screen.getByRole('link', {
          name: 'Open the PDF: [2] Official report',
        }),
      ).toHaveAttribute('href', 'blob:/stories/s1/evidence/r');
      fireEvent.click(
        screen.getByRole('button', { name: 'Play audio: [1] Voice note' }),
      );
      expect(
        container.querySelector('figure.evidence-audio audio'),
      ).toHaveAttribute('src', 'blob:/stories/s1/evidence/n');
      expect(container.querySelector('img[alt^="[2]"]')).toBeNull();
    });

    it('shows the pictures of the justification with their words, and no picture from elsewhere', () => {
      const address = `/stories/s1/text-images/${'a'.repeat(32)}`;
      const container = page({
        justificationHtml: `<p>See.</p><img src="${address}" alt="A map"><img src="https://example.org/x.png" alt="Theirs">`,
      });
      const pictures = container.querySelectorAll(
        '.article-content-wrapper img',
      );
      expect(pictures).toHaveLength(1);
      expect(pictures[0]).toHaveAttribute('src', `blob:${address}`);
      expect(pictures[0]).toHaveAttribute('alt', 'A map');
    });

    it('lets the person press Play again when the video could not be fetched', () => {
      const asked = vi.mocked(useProtectedFile);
      asked.mockClear();
      // The file cannot be read: the hook gives nothing, as it does when the fetch fails
      asked.mockImplementation(() => null);
      page({ evidenceFiles: [files[1]] });
      const play = screen.getByRole('button', { name: /Play video/ });
      fireEvent.click(play);
      fireEvent.click(play);
      const addresses = asked.mock.calls.map(([address]) => address);
      expect(addresses).toContain('/stories/s1/evidence/c');
      expect(addresses).toContain('/stories/s1/evidence/c?retry=2');
      expect(play).toBeEnabled();
      asked.mockImplementation((address: string | null) =>
        address ? { url: `blob:${address}`, type: '', size: 0 } : null,
      );
    });

    it('does not make a link of a source that is not a web address', () => {
      const container = page({
        evidenceFiles: [{ ...files[0], link: 'javascript:alert(1)' }],
      });
      expect(container.querySelector('figcaption a')).toBeNull();
      expect(container.querySelector('figcaption')?.textContent).toContain(
        'javascript:alert(1)',
      );
    });

    it('shows the evidence section for a story that has files and no evidence text', () => {
      const container = page({ evidenceHtml: '', evidenceFiles: files });
      expect(container.textContent).toContain('EVIDENCE AND REFERENCES');
      expect(container.querySelectorAll('figure')).toHaveLength(2);
    });

    it('shows nothing extra for a story that has none', () => {
      expect(page().querySelectorAll('figure')).toHaveLength(0);
    });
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
