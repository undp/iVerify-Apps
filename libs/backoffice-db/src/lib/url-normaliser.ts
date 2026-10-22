const TRACKING_PARAMETERS = [
  /^utm_/i,
  /^mc_/i,
  /^fbclid$/i,
  /^gclid$/i,
  /^igshid$/i,
  /^igsh$/i,
  /^si$/i,
  /^ref$/i,
  /^ref_src$/i,
  /^share$/i,
  /^feature$/i,
];

/**
 * The link reduced to what identifies the page, so the same page shared with different tracking
 * parameters matches: lower-case host without "www.", no fragment, no tracking parameters, other
 * parameters in a fixed order, no trailing slash. Returns null when the text is not a web link.
 * Short links are not resolved.
 */
export function normaliseUrl(raw: string | null | undefined): string | null {
  const text = raw?.trim();
  if (!text) return null;

  // "mailto:x", "javascript:x" and the like are not web links; "example.com:8080/x" (a port) is
  if (
    !/^[a-z][a-z0-9+.-]*:\/\//i.test(text) &&
    /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(text)
  ) {
    return null;
  }

  let url: URL;
  try {
    url = new URL(
      /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`,
    );
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (!url.hostname.includes('.')) return null;

  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  const kept = [...url.searchParams.entries()]
    .filter(([name]) => !TRACKING_PARAMETERS.some((p) => p.test(name)))
    .sort(([a, av], [b, bv]) => a.localeCompare(b) || av.localeCompare(bv));
  const query = new URLSearchParams(kept).toString();
  const path = url.pathname.replace(/\/+$/, '');
  const port = url.port ? `:${url.port}` : '';

  return `${host}${port}${path}${query ? `?${query}` : ''}`;
}
