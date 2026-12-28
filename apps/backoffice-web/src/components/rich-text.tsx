import { useMemo } from 'react';
import { cleanRichHtml } from '../lib/clean-html';
import { cx } from './cx';

/**
 * Shows text written in the rich-text editor. The HTML is cleaned first, whatever its source (it will come from the
 * API, and what is stored there is not trusted), keeping only what the editor itself can write.
 */
export function RichText({
  html,
  className,
}: {
  html: string;
  className?: string;
}) {
  const clean = useMemo(() => cleanRichHtml(html), [html]);
  return (
    <div
      className={cx('rich-text text-sm leading-6 text-text', className)}
      dangerouslySetInnerHTML={{ __html: clean }}
    />
  );
}
