import { Logo } from '../../components/logo';

/**
 * The app's own logo as markup a canvas can draw, with its colours written in instead of theme classes. (The code that
 * makes the markup is loaded when the first card is made, not with the story screen.)
 */
export async function logoMarkup(): Promise<string> {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const style = getComputedStyle(document.documentElement);
  const colour = (name: string, fallback: string) =>
    style.getPropertyValue(name).trim() || fallback;
  return renderToStaticMarkup(<Logo className="" />)
    .replace(
      /class="fill-ui-blue"/g,
      `fill="${colour('--color-ui-blue', '#0385ca')}"`,
    )
    .replace(
      /class="fill-brand-navy"/g,
      `fill="${colour('--color-brand-navy', '#083a7e')}"`,
    )
    .replace(/class="fill-white"/g, 'fill="#ffffff"');
}
