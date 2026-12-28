export type ShareTarget = 'facebook' | 'x' | 'whatsapp' | 'telegram' | 'email';

/**
 * The address that opens each platform's own share window with the link (and the text, where the platform takes
 * one) filled in. The person confirms the post there, signed in as themselves. What the post looks like (picture,
 * title, description) is read by the platform from the page's own Open Graph tags, not from here: Facebook ignores
 * any text given with the link.
 */
export function shareLink(
  target: ShareTarget,
  url: string,
  text: string,
): string {
  const link = encodeURIComponent(url);
  const words = encodeURIComponent(text);
  const both = encodeURIComponent(`${text} ${url}`.trim());
  switch (target) {
    case 'facebook':
      return `https://www.facebook.com/sharer/sharer.php?u=${link}`;
    case 'x':
      return `https://twitter.com/intent/tweet?text=${words}&url=${link}`;
    case 'whatsapp':
      return `https://api.whatsapp.com/send?text=${both}`;
    case 'telegram':
      return `https://t.me/share/url?url=${link}&text=${words}`;
    case 'email':
      return `mailto:?subject=${words}&body=${both}`;
  }
}
