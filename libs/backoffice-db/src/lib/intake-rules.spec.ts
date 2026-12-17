import {
  formatIntakeId,
  IntakeValidationError,
  validateIntake,
} from './intake-rules';

describe('validateIntake', () => {
  it('tidies a submission into the columns of an intake', () => {
    const fields = validateIntake({
      channel: 'Website',
      url: ' https://www.example.com/post?utm_source=x ',
      content: ' Is this true? ',
      email: 'Person@Example.org',
    });
    expect(fields).toMatchObject({
      channel: 'website',
      url: 'https://www.example.com/post?utm_source=x',
      normalisedUrl: 'example.com/post',
      description: 'Is this true?',
      senderEmail: 'person@example.org',
      attachmentUrls: [],
      externalReference: null,
      title: null,
    });
    expect(fields.receivedAt).toBeInstanceOf(Date);
  });

  it('accepts content only, attachments only, and files a tipline kept', () => {
    expect(() =>
      validateIntake({ channel: 'radio', content: 'Heard on the radio' }),
    ).not.toThrow();
    expect(() =>
      validateIntake({
        channel: 'website',
        attachmentUrls: ['https://files.example.com/a.png'],
      }),
    ).not.toThrow();
    expect(() =>
      validateIntake({
        channel: 'whatsapp',
        attachmentUrls: ['/tipline/media/wamid.HBgL%3D%3D'],
      }),
    ).not.toThrow();
  });

  it('accepts the address of a tipline file with its kind, and nothing else after it', () => {
    const make = (address: string) =>
      validateIntake({ channel: 'whatsapp', attachmentUrls: [address] });
    expect(() => make('/tipline/media/wamid.1?kind=audio')).not.toThrow();
    expect(() => make('/tipline/media/wamid.1?kind=Audio')).toThrow(
      /web address/,
    );
    expect(() => make('/tipline/media/wamid.1?other=1')).toThrow(/web address/);
    expect(() => make('/tipline/media/wamid.1?kind=audio&x=1')).toThrow(
      /web address/,
    );
  });

  it('refuses a request with nothing to check', () => {
    expect(() => validateIntake({ channel: 'website' })).toThrow(
      /at least a url, some content or an attachment/,
    );
    expect(() =>
      validateIntake({ channel: 'website', content: '   ', url: ' ' }),
    ).toThrow(IntakeValidationError);
  });

  it.each(['', 'X', '1abc', 'with space', 'UPPER_ok?', 'a'.repeat(31)])(
    'refuses the channel %p',
    (channel) => {
      expect(() => validateIntake({ channel, content: 'text' })).toThrow(
        /channel/,
      );
    },
  );

  it('refuses a url that is not a web address and attachments that are not', () => {
    expect(() =>
      validateIntake({ channel: 'website', url: 'not a link' }),
    ).toThrow(/url must be a web address/);
    expect(() =>
      validateIntake({
        channel: 'website',
        content: 'x',
        attachmentUrls: ['ftp://files.example.com/a'],
      }),
    ).toThrow(/Every attachment/);
  });

  it('refuses too many attachments and text that is too long', () => {
    expect(() =>
      validateIntake({
        channel: 'website',
        attachmentUrls: Array.from(
          { length: 21 },
          (_, i) => `https://f.example.com/${i}`,
        ),
      }),
    ).toThrow(/At most 20/);
    expect(() =>
      validateIntake({ channel: 'website', content: 'x'.repeat(20001) }),
    ).toThrow(/at most 20000/);
    expect(() =>
      validateIntake({
        channel: 'website',
        content: 'x',
        externalReference: 'r'.repeat(201),
      }),
    ).toThrow(/external reference/);
  });

  it('keeps one fingerprint for each attachment, an empty one where it is not known', () => {
    const attachments = ['/tipline/media/a', '/tipline/media/b'];
    expect(
      validateIntake({ channel: 'whatsapp', attachmentUrls: attachments })
        .attachmentHashes,
    ).toEqual(['', '']);
    expect(
      validateIntake({
        channel: 'whatsapp',
        attachmentUrls: attachments,
        attachmentHashes: ['', 'ab'.repeat(32)],
      }).attachmentHashes,
    ).toEqual(['', 'ab'.repeat(32)]);
    expect(
      validateIntake({ channel: 'radio', content: 'Heard' }).attachmentHashes,
    ).toEqual([]);
  });

  it('refuses fingerprints that do not match the attachments or are not fingerprints', () => {
    expect(() =>
      validateIntake({
        channel: 'whatsapp',
        attachmentUrls: ['/tipline/media/a'],
        attachmentHashes: ['ab'.repeat(32), 'cd'.repeat(32)],
      }),
    ).toThrow(/one file fingerprint for each attachment/);
    for (const bad of ['xyz', 'AB'.repeat(32), 'ab'.repeat(31)]) {
      expect(() =>
        validateIntake({
          channel: 'whatsapp',
          attachmentUrls: ['/tipline/media/a'],
          attachmentHashes: [bad],
        }),
      ).toThrow(/64 lower case hexadecimal/);
    }
  });

  it('drops an email that is not usable instead of failing the intake', () => {
    expect(
      validateIntake({ channel: 'website', content: 'x', email: 'nope' })
        .senderEmail,
    ).toBeNull();
  });

  it('uses the arrival time when the received time is in the future, and refuses an invalid date', () => {
    const now = Date.parse('2026-10-22T12:00:00Z');
    const future = new Date(now + 3 * 24 * 60 * 60 * 1000);
    expect(
      validateIntake(
        { channel: 'website', content: 'x', receivedAt: future },
        now,
      ).receivedAt,
    ).toEqual(new Date(now));

    const past = new Date('2026-01-05T10:00:00Z');
    expect(
      validateIntake({ channel: 'radio', content: 'x', receivedAt: past }, now)
        .receivedAt,
    ).toEqual(past);

    expect(() =>
      validateIntake({
        channel: 'website',
        content: 'x',
        receivedAt: new Date('nonsense'),
      }),
    ).toThrow(/not a valid date/);
  });
});

describe('formatIntakeId', () => {
  it('pads the number to four digits at least, and never cuts it', () => {
    expect(formatIntakeId(2026, 1)).toBe('INTAKE-2026-0001');
    expect(formatIntakeId(2026, 42)).toBe('INTAKE-2026-0042');
    expect(formatIntakeId(2026, 9999)).toBe('INTAKE-2026-9999');
    expect(formatIntakeId(2026, 10000)).toBe('INTAKE-2026-10000');
    expect(formatIntakeId(2027, 1234567)).toBe('INTAKE-2027-1234567');
  });
});
