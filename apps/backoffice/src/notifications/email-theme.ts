import theme from '@iverify/theme/theme.css';

/**
 * The colours and the font of the emails come from the theme of the web app (libs/theme), read as text when the
 * app is built, so a change there changes the emails too and nothing is declared twice.
 */
const variables = new Map<string, string>();
for (const [, name, value] of theme.matchAll(/--([\w-]+):\s*([^;]+);/g)) {
  variables.set(name, value.replace(/\s+/g, ' ').trim());
}

const token = (name: string): string => {
  const value = variables.get(name);
  if (!value) throw new Error(`The theme has no --${name}`);
  return value;
};

export const COLOR = {
  /** The header band */
  navy: token('color-brand-navy'),
  /** Accents: the band's edge and the edge of notes and cards */
  azure: token('color-primary-brand'),
  button: token('color-azure-600'),
  link: token('color-ui-blue'),
  azureSoft: token('color-azure-50'),
  ink: token('color-slate-800'),
  body: token('color-slate-700'),
  muted: token('color-slate-500'),
  border: token('color-slate-200'),
  surface: token('color-slate-50'),
  page: token('color-slate-100'),
} as const;

export const FONT = token('font-sans');
