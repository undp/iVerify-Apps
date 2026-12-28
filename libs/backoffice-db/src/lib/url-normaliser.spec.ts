import { normaliseUrl } from './url-normaliser';

describe('normaliseUrl', () => {
  it('lower-cases the host and drops "www.", the fragment and a trailing slash', () => {
    expect(normaliseUrl('HTTPS://WWW.Example.COM/News/Story/#comments')).toBe(
      'example.com/News/Story',
    );
  });

  it('removes tracking parameters and keeps the others in a fixed order', () => {
    expect(
      normaliseUrl(
        'https://example.com/a?utm_source=x&b=2&fbclid=abc&a=1&gclid=1&utm_medium=y',
      ),
    ).toBe('example.com/a?a=1&b=2');
  });

  it('matches the same page shared in different ways', () => {
    const forms = [
      'https://example.com/post/1',
      'http://www.example.com/post/1/',
      'example.com/post/1?utm_campaign=whatsapp',
      '  https://EXAMPLE.com/post/1#top ',
    ];
    expect(new Set(forms.map(normaliseUrl)).size).toBe(1);
  });

  it('keeps pages that differ apart', () => {
    expect(normaliseUrl('https://example.com/post/1')).not.toBe(
      normaliseUrl('https://example.com/post/2'),
    );
    expect(normaliseUrl('https://example.com/watch?v=1')).not.toBe(
      normaliseUrl('https://example.com/watch?v=2'),
    );
  });

  it('keeps a port that is not the default', () => {
    expect(normaliseUrl('http://example.com:8080/x')).toBe(
      'example.com:8080/x',
    );
    expect(normaliseUrl('https://example.com:443/x')).toBe('example.com/x');
  });

  it.each([null, undefined, '', '   ', 'just some words', 'localhost/x'])(
    'gives null for %p',
    (value) => {
      expect(normaliseUrl(value)).toBeNull();
    },
  );

  it('gives null for addresses that are not web links', () => {
    expect(normaliseUrl('ftp://example.com/file')).toBeNull();
    expect(normaliseUrl('mailto:someone@example.com')).toBeNull();
    expect(normaliseUrl('javascript:alert(1)')).toBeNull();
  });
});
