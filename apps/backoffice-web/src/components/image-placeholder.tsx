import { Image as ImageIcon } from 'lucide-react';
import type { CSSProperties } from 'react';
import { cx } from './cx';

const tones = {
  grey: 'bg-slate-100 [--stripe:rgb(226_232_240/0.7)]',
  tan: 'bg-[#f0dcc8] [--stripe:rgb(214_184_150/0.6)]',
};

/**
 * Stands in for a picture that is not there: diagonal stripes with a small picture icon, as the design draws a story
 * image. Used in the previews, where the picture will go.
 */
export function ImagePlaceholder({
  tone = 'grey',
  className,
  icon = true,
  style,
}: {
  tone?: keyof typeof tones;
  className?: string;
  icon?: boolean;
  style?: CSSProperties;
}) {
  return (
    <div
      aria-hidden="true"
      style={style}
      className={cx(
        'flex items-center justify-center bg-[repeating-linear-gradient(135deg,transparent_0_9px,var(--stripe)_9px_10px)]',
        tones[tone],
        className,
      )}
    >
      {icon && (
        <span className="flex size-9 items-center justify-center rounded-lg bg-white/80 text-slate-400 shadow-xs">
          <ImageIcon className="size-4" />
        </span>
      )}
    </div>
  );
}
