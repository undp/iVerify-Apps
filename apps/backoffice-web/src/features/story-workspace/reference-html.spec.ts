import { describe, expect, it } from 'vitest';
import { nextReferenceNumber, referenceHtml } from './reference-html';

const labels = { Media: 'Media', Document: 'Document', Source: 'Source' };

describe('nextReferenceNumber', () => {
  it('starts at 1 and goes on from the highest number written', () => {
    expect(nextReferenceNumber('')).toBe(1);
    expect(nextReferenceNumber('<p>[1] A</p><p>[2] B</p>')).toBe(3);
    expect(nextReferenceNumber('<p>[4] Skipped ahead</p>')).toBe(5);
  });
});

describe('referenceHtml', () => {
  it('writes the number, the title with its type and date, the link and the notes', () => {
    expect(
      referenceHtml(
        {
          type: 'Media',
          title: 'Earliest upload',
          link: 'https://v.example.org/1',
          notes: 'Found by reverse search',
          observed: '14 Aug 2019',
        },
        1,
        labels,
      ),
    ).toBe(
      '<p><strong>[1]</strong> Earliest upload (Media, 14 Aug 2019) — <a href="https://v.example.org/1">https://v.example.org/1</a> — Found by reverse search</p>',
    );
  });

  it('leaves out what was not given', () => {
    expect(
      referenceHtml(
        {
          type: 'Source',
          title: 'Duty officer',
          link: '',
          notes: '',
          observed: '',
        },
        3,
        labels,
      ),
    ).toBe('<p><strong>[3]</strong> Duty officer (Source)</p>');
  });

  it('escapes what was written, and drops an address that is not a web address', () => {
    const html = referenceHtml(
      {
        type: 'Document',
        title: '<img src=x onerror=alert(1)>',
        link: 'javascript:alert(1)',
        notes: 'a & b',
        observed: '',
      },
      2,
      labels,
    );
    expect(html).not.toContain('<img');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('a &amp; b');
  });
});
