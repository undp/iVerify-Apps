/**
 * The share card of a published story: one picture to post on social media, with the verdict, the headline, the claim
 * and what was found, the story's picture and the iVerify logo. It is drawn on a canvas in the browser, so it needs no
 * server and no library.
 *
 * The layout (picture first, the verdict over its lower edge) is the one approved for FB-16. Long texts first get
 * smaller, down to a floor, and are then cut with "…", so the card is always readable whatever the verdict, the
 * language or the length of what was written.
 */

export type CardSize = 'square' | 'tall';

/** The pixel sizes: a post (Facebook, Instagram, WhatsApp) and a story or status. */
export const CARD_SIZES: Record<CardSize, { width: number; height: number }> = {
  square: { width: 1080, height: 1080 },
  tall: { width: 1080, height: 1920 },
};

export interface ShareCard {
  size: CardSize;
  headline: string;
  claim: string;
  finding: string;
  verdict: { name: string; colour: string };
  labels: { claim: string; finding: string };
  /** The address of the site, as printed in the footer */
  site: string;
  /** The line under it, such as "Checked 14 December 2026" */
  dateLine: string;
  /** The story's picture, drawn to fill the top; a plain block when there is none */
  picture: CanvasImageSource | null;
  logo: CanvasImageSource | null;
  /** For upper-casing the verdict and the labels the way the language does it */
  language: string;
}

const FONT = '"Inter Variable", Inter, system-ui, "Segoe UI", sans-serif';
const INK = '#10151c';
const MUTED = '#64748b';
const CLAIM_INK = '#334155';
const LINE = '#e2e8f0';
const NAVY = '#083a7e';
const MARGIN = 56;
const FOOTER = 130;
/** Text may shrink to this much of its normal size before it is cut */
const SMALLEST = 0.72;

/** More than this cannot be on a card, and a text of many thousands of characters would only slow the drawing. */
export const MOST_CHARACTERS = 2000;
const capped = (text: string): string => {
  const chars = Array.from(text.trim());
  return chars.length > MOST_CHARACTERS
    ? chars.slice(0, MOST_CHARACTERS).join('')
    : text.trim();
};

/** What a text measures at a font size; the drawing passes the canvas's own, the tests pass a fake. */
export type Measure = (text: string, size: number, weight: number) => number;

/** White words on the dark verdict colours, black on the light ones (amber and light green are too pale for white). */
export function inkFor(colour: string): string {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(colour)?.[1];
  if (!hex) return '#ffffff';
  const full =
    hex.length === 3 ? [...hex].map((digit) => digit + digit).join('') : hex;
  const [r, g, b] = [0, 2, 4]
    .map((at) => parseInt(full.slice(at, at + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  // Where black and white words read equally well is a luminance of about 0.195
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.195 ? '#10151c' : '#ffffff';
}

/** Breaks a text into lines no wider than `width`; a word wider than that is broken where it must be. */
export function wrapLines(
  text: string,
  width: number,
  fits: (line: string) => number,
): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (fits(next) <= width) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      line = word;
      // A word that is wider than the card, a web address say: break it, by whole characters (an emoji is two units)
      let chars = Array.from(line);
      while (chars.length > 1 && fits(chars.join('')) > width) {
        // The most characters that fit, found by halving (a text with no spaces may be thousands of characters)
        let low = 1;
        let high = chars.length - 1;
        while (low < high) {
          const middle = (low + high + 1) >> 1;
          if (fits(chars.slice(0, middle).join('')) <= width) low = middle;
          else high = middle - 1;
        }
        lines.push(chars.slice(0, low).join(''));
        chars = chars.slice(low);
      }
      line = chars.join('');
    }
    if (line) lines.push(line);
  }
  return lines;
}

/** The first `count` lines, the last one cut short with "…" if anything was left out. */
export function cutLines(
  lines: string[],
  count: number,
  width: number,
  fits: (line: string) => number,
): string[] {
  if (lines.length <= count) return lines;
  const kept = lines.slice(0, Math.max(1, count));
  let last = `${kept[kept.length - 1]}…`;
  while (Array.from(last).length > 2 && fits(last) > width) {
    last = `${Array.from(last).slice(0, -2).join('').trimEnd()}…`;
  }
  kept[kept.length - 1] = last;
  return kept;
}

interface Block {
  /** Which part of the card; the drawing looks at this */
  kind: 'headline' | 'claim' | 'finding';
  lines: string[];
  size: number;
  weight: number;
  /** The label above it, if any */
  label?: string;
}

interface Geometry {
  /** Where the text starts, just under the verdict */
  top: number;
  /** Where it must end, above the footer */
  bottom: number;
  width: number;
  headline: number;
  claim: number;
  finding: number;
  gap: number;
  /** Space taken by a label and the gap under it */
  labelHeight: number;
}

const LINE_HEIGHT = { headline: 1.14, claim: 1.3, finding: 1.3 } as const;

const heightOf = (block: Block, geometry: Geometry): number =>
  block.lines.length * block.size * LINE_HEIGHT[block.kind] +
  (block.label ? geometry.labelHeight : 0);

/**
 * What to write and how big. Everything shrinks together, down to the floor; if it still does not fit, the finding is
 * cut first, then the claim, then the headline, always keeping a line or two of each.
 */
export function layoutText(
  card: Pick<ShareCard, 'headline' | 'claim' | 'finding' | 'labels'>,
  geometry: Geometry,
  measure: Measure,
): Block[] {
  const make = (scale: number): Block[] => {
    const blocks: Block[] = [];
    const add = (
      kind: Block['kind'],
      text: string,
      base: number,
      weight: number,
      label?: string,
    ) => {
      if (!text.trim()) return;
      text = capped(text);
      const size = Math.round(base * scale);
      const width = kind === 'finding' ? geometry.width - 34 : geometry.width;
      blocks.push({
        kind,
        size,
        weight,
        label,
        lines: wrapLines(text, width, (t) => measure(t, size, weight)),
      });
    };
    add('headline', card.headline, geometry.headline, 800);
    add(
      'claim',
      card.claim.trim() ? `“${card.claim.trim()}”` : '',
      geometry.claim,
      400,
      card.labels.claim,
    );
    add('finding', card.finding, geometry.finding, 500, card.labels.finding);
    return blocks;
  };
  const total = (blocks: Block[]) =>
    blocks.reduce((sum, block) => sum + heightOf(block, geometry), 0) +
    Math.max(0, blocks.length - 1) * geometry.gap;
  const room = geometry.bottom - geometry.top;

  let scale = 1;
  let blocks = make(scale);
  while (total(blocks) > room && scale > SMALLEST) {
    scale = Math.max(SMALLEST, scale - 0.04);
    blocks = make(scale);
  }
  // Still too much: cut line by line, never leaving one part with a single line while another keeps many. The
  // headline gives way first, since it is the longest and the claim and the finding are what the card is for.
  const steps = [
    ['headline', 4],
    ['finding', 3],
    ['claim', 2],
    ['headline', 3],
    ['finding', 2],
    ['claim', 1],
    ['headline', 2],
    ['finding', 1],
  ] as const;
  for (const [kind, minimum] of steps) {
    const block = blocks.find((item) => item.kind === kind);
    while (block && total(blocks) > room && block.lines.length > minimum) {
      const width = kind === 'finding' ? geometry.width - 34 : geometry.width;
      block.lines = cutLines(block.lines, block.lines.length - 1, width, (t) =>
        measure(t, block.size, block.weight),
      );
    }
  }
  return blocks;
}

const roundRect = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) => {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
};

/** Draws `image` to fill the rectangle, cut from the middle where its shape differs. */
function drawCover(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const source = image as {
    width?: number;
    height?: number;
    naturalWidth?: number;
    naturalHeight?: number;
  };
  const sw = source.naturalWidth ?? source.width ?? 0;
  const sh = source.naturalHeight ?? source.height ?? 0;
  if (!sw || !sh) return;
  const scale = Math.max(w / sw, h / sh);
  const cw = w / scale;
  const ch = h / scale;
  ctx.drawImage(image, (sw - cw) / 2, (sh - ch) / 2, cw, ch, x, y, w, h);
}

/** Draws the card on a canvas of the right size (this sets the canvas's width and height). */
export function drawShareCard(
  canvas: HTMLCanvasElement,
  card: ShareCard,
): void {
  const { width: W, height: H } = CARD_SIZES[card.size];
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const tall = card.size === 'tall';
  const upper = (text: string) => text.toLocaleUpperCase(card.language);
  const font = (size: number, weight: number) => `${weight} ${size}px ${FONT}`;
  const measure: Measure = (text, size, weight) => {
    ctx.font = font(size, weight);
    return ctx.measureText(text).width;
  };
  const spaced = (px: number) => {
    // Letter spacing is not in every browser; the labels look fine without it
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${px}px`;
  };

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // The picture, or a plain block when the story has none
  const pictureHeight = tall ? 760 : 400;
  if (card.picture) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, pictureHeight);
    ctx.clip();
    drawCover(ctx, card.picture, 0, 0, W, pictureHeight);
    ctx.restore();
  } else {
    ctx.fillStyle = '#dbe7f1';
    ctx.fillRect(0, 0, W, pictureHeight);
  }

  // The verdict, over the picture's lower edge, in its colour. A long name gets smaller, then is cut.
  const verdict = upper(card.verdict.name);
  let verdictSize = 44;
  spaced(1.8);
  while (
    verdictSize > 26 &&
    measure(verdict, verdictSize, 800) > W - 2 * MARGIN - 60
  ) {
    verdictSize -= 2;
  }
  let verdictText = verdict;
  while (
    Array.from(verdictText).length > 3 &&
    measure(verdictText, verdictSize, 800) > W - 2 * MARGIN - 60
  ) {
    verdictText = `${Array.from(verdictText).slice(0, -2).join('').trimEnd()}…`;
  }
  const pillWidth = measure(verdictText, verdictSize, 800) + 60;
  const pillHeight = verdictSize + 34;
  const pillTop = pictureHeight - Math.round(pillHeight / 2) + 4;
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, MARGIN - 8, pillTop - 8, pillWidth + 16, pillHeight + 16, 22);
  ctx.fill();
  ctx.fillStyle = card.verdict.colour;
  roundRect(ctx, MARGIN, pillTop, pillWidth, pillHeight, 14);
  ctx.fill();
  ctx.fillStyle = inkFor(card.verdict.colour);
  ctx.font = font(verdictSize, 800);
  ctx.textBaseline = 'middle';
  ctx.fillText(verdictText, MARGIN + 30, pillTop + pillHeight / 2 + 2);
  spaced(0);

  // The words
  const top = pillTop + pillHeight + (tall ? 52 : 36);
  const geometry: Geometry = {
    top,
    bottom: H - FOOTER - 24,
    width: W - 2 * MARGIN,
    headline: tall ? 66 : 52,
    claim: tall ? 38 : 29,
    finding: tall ? 40 : 31,
    gap: tall ? 52 : 26,
    labelHeight: tall ? 40 : 32,
  };
  const blocks = layoutText(card, geometry, measure);
  ctx.textBaseline = 'alphabetic';
  let y = top;
  for (const block of blocks) {
    const indent = block.kind === 'finding' ? 34 : 0;
    const lineHeight = block.size * LINE_HEIGHT[block.kind];
    const blockTop = y;
    if (block.label) {
      ctx.fillStyle = MUTED;
      ctx.font = font(tall ? 26 : 22, 700);
      spaced(2.6);
      ctx.fillText(upper(block.label), MARGIN + indent, y + (tall ? 26 : 22));
      spaced(0);
      y += geometry.labelHeight;
    }
    ctx.font = font(block.size, block.weight);
    ctx.fillStyle = block.kind === 'claim' ? CLAIM_INK : INK;
    for (const line of block.lines) {
      y += lineHeight;
      ctx.fillText(
        line,
        MARGIN + indent,
        y - (lineHeight - block.size) / 2 - block.size * 0.12,
      );
    }
    if (block.kind === 'finding') {
      // The bar in the verdict's colour beside what was found
      ctx.fillStyle = card.verdict.colour;
      ctx.fillRect(MARGIN, blockTop, 10, y - blockTop);
    }
    y += geometry.gap;
  }

  // The footer: the logo, the site and the date
  const footerTop = H - FOOTER;
  ctx.fillStyle = LINE;
  ctx.fillRect(0, footerTop, W, 2);
  if (card.logo) {
    ctx.drawImage(
      card.logo,
      MARGIN,
      footerTop + (FOOTER - 69) / 2 + 1,
      210,
      69,
    );
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = NAVY;
  // A long address gets smaller rather than run under the logo
  let siteSize = 28;
  while (
    siteSize > 16 &&
    measure(card.site, siteSize, 700) > W - 2 * MARGIN - 250
  ) {
    siteSize -= 2;
  }
  ctx.font = font(siteSize, 700);
  ctx.fillText(card.site, W - MARGIN, footerTop + 56);
  ctx.fillStyle = '#475569';
  ctx.font = font(24, 400);
  ctx.fillText(card.dateLine, W - MARGIN, footerTop + 92);
  ctx.textAlign = 'left';
}
