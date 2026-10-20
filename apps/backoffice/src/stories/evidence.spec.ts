import { BadRequestException } from '@nestjs/common';
import {
  cleanEvidence,
  EvidenceItem,
  evidenceFileLimit,
  evidenceHtml,
  evidenceOf,
  legacyEvidence,
} from './evidence';

const item = (over: Partial<EvidenceItem> = {}): EvidenceItem => ({
  id: 'a1',
  kind: 'media',
  title: 'Earliest upload',
  observed: '14 Aug 2019',
  link: 'https://video.example.org/watch/1',
  notes: 'Found with a reverse image search',
  file: null,
  ...over,
});

describe('cleanEvidence', () => {
  it('trims what was written and keeps the file of a reference that was there', () => {
    const file = { name: 'a.jpg', mimeType: 'image/jpeg', size: 10 };
    const [kept, added] = cleanEvidence(
      [
        { id: 'a1', kind: 'media', title: '  Earliest upload ', link: ' ' },
        {
          id: 'b2',
          kind: 'source',
          title: 'Phone call',
          notes: ' no flooding ',
        },
      ],
      [item({ file })],
    );
    expect(kept).toMatchObject({ title: 'Earliest upload', link: '', file });
    expect(added).toMatchObject({ notes: 'no flooding', file: null });
  });

  it.each([
    [[{ id: 'a1', kind: 'media', title: ' ' }], /needs a title/],
    [[{ id: 'bad id!', kind: 'media', title: 'x' }], /no valid ID/],
    [
      [
        { id: 'a', kind: 'media', title: 'x' },
        { id: 'a', kind: 'media', title: 'y' },
      ],
      /more than once/,
    ],
    [[{ id: 'a', kind: 'video', title: 'x' }], /unknown type/],
    [
      [{ id: 'a', kind: 'media', title: 'x', link: 'ftp://example.org' }],
      /must be a web address/,
    ],
    [
      [{ id: 'a', kind: 'media', title: 'x', notes: 'n'.repeat(5001) }],
      /at most 5000 characters/,
    ],
  ])('refuses %j', (input, message) => {
    expect(() => cleanEvidence(input as never, [])).toThrow(message);
    expect(() => cleanEvidence(input as never, [])).toThrow(
      BadRequestException,
    );
  });

  it('refuses more than fifty references', () => {
    const many = Array.from({ length: 51 }, (_, n) => ({
      id: `r${n}`,
      kind: 'source' as const,
      title: 'x',
    }));
    expect(() => cleanEvidence(many, [])).toThrow(/at most 50 references/);
  });
});

describe('evidenceHtml', () => {
  it('numbers the references and writes their type, date, link and notes, escaped', () => {
    expect(
      evidenceHtml([
        item(),
        item({
          id: 'b',
          kind: 'source',
          title: 'A & B <b>',
          observed: '',
          link: '',
          notes: '',
        }),
      ]),
    ).toBe(
      '<p><strong>[1]</strong> Earliest upload (Media, 14 Aug 2019) — <a href="https://video.example.org/watch/1">https://video.example.org/watch/1</a> — Found with a reverse image search</p>' +
        '<p><strong>[2]</strong> A &amp; B &lt;b&gt; (Source)</p>',
    );
  });

  it('is empty for no references', () => {
    expect(evidenceHtml([])).toBe('');
  });
});

describe('legacyEvidence', () => {
  it('reads the paragraphs the screens used to write, one reference each', () => {
    const items = legacyEvidence(
      evidenceHtml([
        item(),
        item({ id: 'b', title: 'Report', link: '', notes: '' }),
      ]),
    );
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      id: 'legacy-1',
      title: 'Earliest upload',
      link: 'https://video.example.org/watch/1',
      notes: 'Found with a reverse image search',
    });
    expect(items[1]).toMatchObject({
      id: 'legacy-2',
      title: 'Report',
      link: '',
    });
  });

  it('makes one reference of a text without paragraphs, and none of an empty one', () => {
    expect(legacyEvidence('Weather report, 29 Sep')).toEqual([
      expect.objectContaining({ title: 'Weather report, 29 Sep' }),
    ]);
    expect(legacyEvidence('  ')).toEqual([]);
  });
});

describe('evidenceOf', () => {
  it('prefers the references that are kept, and falls back to the older text', () => {
    expect(
      evidenceOf({
        evidenceItems: [item()],
        evidenceAndReferences: '<p>old</p>',
      }),
    ).toHaveLength(1);
    expect(
      evidenceOf({ evidenceItems: null, evidenceAndReferences: '<p>old</p>' }),
    ).toEqual([expect.objectContaining({ title: 'old' })]);
    expect(
      evidenceOf({ evidenceItems: [], evidenceAndReferences: '<p>old</p>' }),
    ).toEqual([]);
  });
});

describe('evidenceFileLimit', () => {
  it('allows photos up to 10 MB and videos up to 50 MB, and nothing else', () => {
    expect(evidenceFileLimit('image/jpeg')).toBe(10 * 1024 * 1024);
    expect(evidenceFileLimit('video/mp4')).toBe(50 * 1024 * 1024);
    expect(evidenceFileLimit('application/pdf')).toBeNull();
    expect(evidenceFileLimit('image/gif')).toBeNull();
  });
});
