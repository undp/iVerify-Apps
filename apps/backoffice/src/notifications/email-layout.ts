import { COLOR, FONT } from './email-theme';

/**
 * The look shared by every email the back office sends: a navy header with the iVerify name, a white card, and a quiet
 * footer for the sign-off. Its colours and font are read from the theme of the
 * web app (see email-theme.ts), so nothing is declared twice.
 *
 * A new email is a `renderEmail` call with its own body, put together from the parts below (`paragraph`, `button`,
 * `note`, `card`, `link`). Email clients ignore most CSS, so this is tables with inline styles, system fonts and a
 * button made of a table cell. The only classes are for a small-screen rule that clients without it can skip.
 */

export const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** Only web addresses are put in a link; anything else (such as a script address) is left out. */
export const safeLink = (address: string): string | null => {
  try {
    const { protocol } = new URL(address);
    return protocol === 'http:' || protocol === 'https:' ? address : null;
  } catch {
    return null;
  }
};

/** A paragraph. `html` is already escaped by the caller (it may hold the other parts, such as `link`). */
export const paragraph = (html: string, extra = ''): string =>
  `<p style="margin:0 0 16px 0;font-size:15px;line-height:24px;color:${COLOR.body};${extra}">${html}</p>`;

/** Small, quiet text, for what is good to know but not what the email is about. */
export const small = (html: string): string =>
  `<p style="margin:0 0 16px 0;font-size:13px;line-height:20px;color:${COLOR.muted};word-break:break-word;">${html}</p>`;

/** Bold text in the heading colour. */
export const strong = (text: string): string =>
  `<strong style="color:${COLOR.ink};">${escapeHtml(text)}</strong>`;

/** A link in the theme's blue. An address that is not a web address gives the plain label. */
export const link = (label: string, address: string, bold = false): string => {
  const href = safeLink(address);
  return href
    ? `<a href="${escapeHtml(href)}" style="color:${COLOR.link};text-decoration:none;${bold ? 'font-weight:600;' : ''}">${escapeHtml(label)}</a>`
    : escapeHtml(label);
};

/** A button that is a table cell, so it keeps its colour and padding in Outlook too. Nothing for a bad address. */
export const button = (label: string, address: string): string => {
  const href = safeLink(address);
  if (!href) return '';
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 20px 0;"><tr><td align="center" bgcolor="${COLOR.button}" style="border-radius:8px;"><a href="${escapeHtml(href)}" style="display:inline-block;padding:13px 28px;font-family:${FONT};font-size:15px;font-weight:600;line-height:20px;color:#ffffff;text-decoration:none;border-radius:8px;">${escapeHtml(label)}</a></td></tr></table>`;
};

/** A box with a blue edge for what the person should know before they act. */
export const note = (html: string): string =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 20px 0;"><tr><td style="background:${COLOR.azureSoft};border-left:4px solid ${COLOR.azure};border-radius:6px;padding:12px 16px;font-size:14px;line-height:22px;color:${COLOR.body};">${html}</td></tr></table>`;

/**
 * An outlined card, for one item in the email (a fact-check, a list entry). With a picture (a web address) it sits at the
 * left; `accent` gives the card the blue edge of a note.
 */
export const card = (input: {
  html: string;
  imageUrl?: string | null;
  accent?: boolean;
}): string => {
  const image = input.imageUrl ? safeLink(input.imageUrl) : null;
  const edge = input.accent ? `border-left:4px solid ${COLOR.azure};` : '';
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 14px 0;border:1px solid ${COLOR.border};${edge}border-radius:8px;"><tr>${
    image
      ? `<td style="width:132px;padding:12px 0 12px 12px;vertical-align:top;"><img src="${escapeHtml(image)}" alt="" width="120" style="display:block;width:120px;height:auto;border-radius:6px;"></td>`
      : ''
  }<td style="padding:12px 16px;vertical-align:top;">${input.html}</td></tr></table>`;
};

/** The title of a card: a link when the entry has an address, in the heading colour. */
export const cardTitle = (title: string, address?: string | null): string => {
  const href = address ? safeLink(address) : null;
  const text = escapeHtml(title);
  return `<div style="font-size:15px;line-height:22px;font-weight:600;color:${COLOR.ink};">${
    href
      ? `<a href="${escapeHtml(href)}" style="color:${COLOR.ink};text-decoration:none;">${text}</a>`
      : text
  }</div>`;
};

/** The line under a card's title, such as a date. */
export const cardMeta = (text: string): string =>
  `<div style="margin:2px 0 6px 0;font-size:13px;line-height:20px;color:${COLOR.muted};">${escapeHtml(text)}</div>`;

export interface EmailLayout {
  /** The language code of the email (the `lang` of the page) */
  language: string;
  /** The heading of the email, also its page title */
  title: string;
  /** The line some mail apps show beside the subject; not shown in the email itself */
  preheader: string;
  /** The greeting at the top ("Hello,"), when there is one */
  greeting?: string;
  /** What the email says, made of the parts above */
  body: string;
  /** The sign-off in the footer: "Best regards," and the team */
  signature?: { regards: string; team: string };
}

/** The whole page of an email around its body. */
export function renderEmail(layout: EmailLayout): string {
  const greeting = layout.greeting
    ? paragraph(escapeHtml(layout.greeting))
    : '';
  const footer = layout.signature
    ? `
            <tr>
              <td class="pad" style="padding:20px 32px 28px 32px;border-top:1px solid ${COLOR.border};background:${COLOR.surface};font-size:14px;line-height:22px;color:${COLOR.muted};">
                ${escapeHtml(layout.signature.regards)}<br><strong style="color:${COLOR.ink};">${escapeHtml(layout.signature.team)}</strong>
              </td>
            </tr>`
    : '';
  return `<!DOCTYPE html>
<html lang="${escapeHtml(layout.language)}">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light">
    <title>${escapeHtml(layout.title)}</title>
    <style>
      @media (max-width: 620px) {
        .card { border-radius: 0 !important; }
        .pad { padding-left: 20px !important; padding-right: 20px !important; }
      }
    </style>
  </head>
  <body style="margin:0;padding:0;background:${COLOR.page};">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${COLOR.page};">${escapeHtml(layout.preheader)}</div>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:${COLOR.page};">
      <tr>
        <td align="center" style="padding:24px 12px;">
          <table role="presentation" class="card" cellpadding="0" cellspacing="0" border="0" width="600" style="width:100%;max-width:600px;background:#ffffff;border:1px solid ${COLOR.border};border-radius:12px;overflow:hidden;font-family:${FONT};color:${COLOR.body};">
            <tr>
              <td class="pad" style="background:${COLOR.navy};padding:22px 32px;border-bottom:4px solid ${COLOR.azure};">
                <span style="font-family:${FONT};font-size:24px;font-weight:700;letter-spacing:-0.5px;color:#ffffff;">iVerify</span><span style="font-family:${FONT};font-size:15px;font-weight:500;letter-spacing:0;color:#a9d7f0;padding-left:8px;">Fact-Checking Portal</span>
              </td>
            </tr>
            <tr>
              <td class="pad" style="padding:32px 32px 12px 32px;">
                <h1 style="margin:0 0 20px 0;font-size:22px;line-height:30px;font-weight:700;letter-spacing:-0.3px;color:${COLOR.ink};">${escapeHtml(layout.title)}</h1>
                ${greeting}
                ${layout.body}
              </td>
            </tr>${footer}
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}
