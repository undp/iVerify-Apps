/** The colours offered under the box: the verdict colours of the design and a few more. */
export const PALETTE = [
  '#10B981',
  '#84CC16',
  '#EAB308',
  '#EA8A3C',
  '#EF4444',
  '#615D67',
  '#0385CA',
  '#8B5CF6',
  '#EC4899',
  '#14B8A6',
  '#06B6D4',
  '#92400E',
];

const HEX = /^#[0-9a-f]{6}$/i;

/** Whether the text is a colour such as #2e7d32. */
export const isHexColour = (text: string): boolean => HEX.test(text);
