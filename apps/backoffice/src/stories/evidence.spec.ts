import { BadRequestException } from '@nestjs/common';
import {
  cleanEvidence,
  EvidenceItem,
  evidenceFileKind,
  evidenceFileLimit,
  evidenceMimeType,
  evidenceHtml,
  evidenceOf,
  legacyEvidence,
  looksLikePdf,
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

describe('the date of a reference', () => {
  const now = new Date('2026-12-16T12:00:00Z');
  const send = (observed: string, existing: EvidenceItem[] = []) =>
    cleanEvidence(
      [{ id: 'a1', kind: 'media', title: 'Upload', observed }],
      existing,
      now,
    )[0].observed;

  it('takes a real day, and none', () => {
    expect(send('2019-08-14')).toBe('2019-08-14');
    expect(send(' 2024-02-29 ')).toBe('2024-02-29');
    expect(send('2026-12-16')).toBe('2026-12-16');
    expect(send('')).toBe('');
  });

  it.each([
    '14 Aug 2019',
    'yesterday',
    '2019-8-4',
    '2019-02-29',
    '2019-13-01',
    '2019-04-31',
    '0000-01-01',
    '2019-08-14T10:00:00Z',
  ])('refuses %s as a new date, saying how to write one', (observed) => {
    expect(() => send(observed)).toThrow(
      'The date of reference 1 must be a real date, written like 2019-08-14',
    );
  });

  it('refuses a date in the future, allowing for the clocks ahead of UTC', () => {
    // 12:00 UTC on the 16th is already the 17th where the clocks are 14 hours ahead
    expect(send('2026-12-17')).toBe('2026-12-17');
    expect(() => send('2026-12-18')).toThrow(
      'The date of reference 1 cannot be in the future',
    );
    expect(() => send('2030-01-01')).toThrow(BadRequestException);
  });

  it('keeps a date typed as text before, as long as it is not changed', () => {
    const before = [item({ observed: 'Summer 2019' })];
    expect(send('Summer 2019', before)).toBe('Summer 2019');
    expect(() => send('Summer 2020', before)).toThrow(/real date/);
    expect(send('2020-07-01', before)).toBe('2020-07-01');
    expect(send('', before)).toBe('');
    // another reference cannot take the text over
    expect(() =>
      cleanEvidence(
        [{ id: 'new', kind: 'media', title: 'x', observed: 'Summer 2019' }],
        before,
        now,
      ),
    ).toThrow(/real date/);
  });

  it('is shown as 14 Aug 2019, and text stays as written', () => {
    expect(evidenceHtml([item({ observed: '2019-08-14' })])).toContain(
      '(Media, 14 Aug 2019)',
    );
    expect(evidenceHtml([item({ observed: '2024-01-01' })])).toContain(
      '(Media, 1 Jan 2024)',
    );
    expect(evidenceHtml([item({ observed: '3 Sept. 2019' })])).toContain(
      '(Media, 3 Sept. 2019)',
    );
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

describe('the files a reference can keep', () => {
  const MB = 1024 * 1024;

  it('allows photos up to 10 MB, videos and recordings up to 50 MB and PDFs up to 25 MB', () => {
    expect(evidenceFileLimit('image/jpeg')).toBe(10 * MB);
    expect(evidenceFileLimit('video/mp4')).toBe(50 * MB);
    for (const type of ['audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav']) {
      expect(evidenceFileLimit(type)).toBe(50 * MB);
      expect(evidenceFileKind(type)).toBe('audio');
    }
    expect(evidenceFileLimit('application/pdf')).toBe(25 * MB);
    expect(evidenceFileKind('application/pdf')).toBe('document');
  });

  it('takes the other names of the audio types as the one they stand for', () => {
    expect(evidenceMimeType('audio/x-m4a')).toBe('audio/mp4');
    expect(evidenceMimeType('audio/mp3')).toBe('audio/mpeg');
    expect(evidenceMimeType('audio/x-wav')).toBe('audio/wav');
    expect(evidenceMimeType('application/ogg')).toBe('audio/ogg');
    expect(evidenceMimeType('Audio/OGG')).toBe('audio/ogg');
    expect(evidenceFileLimit('audio/x-m4a')).toBe(50 * MB);
  });

  it('refuses everything else', () => {
    for (const type of [
      'image/gif',
      'image/svg+xml',
      'audio/aac',
      'audio/webm',
      'text/html',
      'application/msword',
      'application/zip',
      '',
    ]) {
      expect(evidenceFileLimit(type)).toBeNull();
    }
  });
});

describe('looksLikePdf', () => {
  it('accepts a file that starts with the PDF header, also after a few stray bytes', () => {
    expect(looksLikePdf(Buffer.from('%PDF-1.7\n%\xe2\xe3'))).toBe(true);
    expect(looksLikePdf(Buffer.from('\xef\xbb\xbf  %PDF-1.4'))).toBe(true);
    expect(
      looksLikePdf(Buffer.concat([Buffer.alloc(1000), Buffer.from('%PDF-')])),
    ).toBe(true);
  });

  it('refuses a renamed file, an empty one, and a header that is too far in', () => {
    expect(looksLikePdf(Buffer.from('<html><script>alert(1)</script>'))).toBe(
      false,
    );
    expect(looksLikePdf(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe(false);
    expect(looksLikePdf(Buffer.alloc(0))).toBe(false);
    expect(looksLikePdf(Buffer.from('%PDF'))).toBe(false);
    expect(
      looksLikePdf(Buffer.concat([Buffer.alloc(1100), Buffer.from('%PDF-')])),
    ).toBe(false);
  });
});
