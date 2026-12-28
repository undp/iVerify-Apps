import { describe, expect, it } from 'vitest';
import { shareLink } from './share-links';

const URL_ = 'https://site.example.org/fact-checks/water?a=1&b=2';
const TEXT = 'FACT-CHECK: Water. Verdict: False.';

describe('share links', () => {
  it('gives Facebook only the link, which it reads the card from', () => {
    expect(shareLink('facebook', URL_, TEXT)).toBe(
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(URL_)}`,
    );
  });

  it('gives X the text and the link apart', () => {
    const link = new URL(shareLink('x', URL_, TEXT));
    expect(link.hostname).toBe('twitter.com');
    expect(link.searchParams.get('text')).toBe(TEXT);
    expect(link.searchParams.get('url')).toBe(URL_);
  });

  it('puts the link after the text for WhatsApp and email, whole and encoded', () => {
    expect(
      new URL(shareLink('whatsapp', URL_, TEXT)).searchParams.get('text'),
    ).toBe(`${TEXT} ${URL_}`);
    expect(shareLink('email', URL_, TEXT)).toContain(
      `body=${encodeURIComponent(`${TEXT} ${URL_}`)}`,
    );
  });

  it('gives Telegram the link and the text apart', () => {
    const link = new URL(shareLink('telegram', URL_, TEXT));
    expect(link.searchParams.get('url')).toBe(URL_);
    expect(link.searchParams.get('text')).toBe(TEXT);
  });
});
