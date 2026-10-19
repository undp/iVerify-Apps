import type { Reference, ReferenceType } from './add-reference-dialog';

const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** The number after the highest [n] already written in the evidence text, so a new reference is cited as the next. */
export function nextReferenceNumber(html: string): number {
  const numbers = [...html.matchAll(/\[(\d{1,3})\]/g)].map((match) =>
    Number(match[1]),
  );
  return numbers.length ? Math.max(...numbers) + 1 : 1;
}

/**
 * A reference as a numbered paragraph: "[1] Title (Media, 14 Aug 2019) — link — notes". The address is only used when
 * it is a web address; everything written is escaped.
 */
export function referenceHtml(
  reference: Reference,
  number: number,
  typeLabels: Record<ReferenceType, string>,
): string {
  const kind = [typeLabels[reference.type], reference.observed]
    .filter(Boolean)
    .join(', ');
  const parts = [
    `<strong>[${number}]</strong> ${escapeHtml(reference.title)}${kind ? ` (${escapeHtml(kind)})` : ''}`,
  ];
  if (/^https?:\/\//i.test(reference.link)) {
    const href = escapeHtml(reference.link);
    parts.push(`<a href="${href}">${href}</a>`);
  }
  if (reference.notes) parts.push(escapeHtml(reference.notes));
  return `<p>${parts.join(' — ')}</p>`;
}
