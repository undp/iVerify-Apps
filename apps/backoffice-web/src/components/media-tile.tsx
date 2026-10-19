import { Play } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/**
 * A preview of an attached video or picture: a dark frame with a play button, the length at the lower left and the
 * type and size at the lower right, and under it the file name with a Preview link. The picture itself is not
 * drawn yet; the API gives a link, and the tile will show a thumbnail when it does.
 */
export function MediaTile({
  fileName,
  duration,
  kind,
  size,
  onPreview,
}: {
  fileName: string;
  duration?: string;
  kind: string;
  size: string;
  onPreview?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-line bg-white p-3">
      <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-md bg-gradient-to-b from-slate-800 to-slate-900">
        <span className="flex size-10 items-center justify-center rounded-full bg-white/25 text-white">
          <Play aria-hidden="true" className="size-4 fill-current" />
        </span>
        {duration && (
          <span className="absolute bottom-2 left-2 rounded bg-black/70 px-1.5 py-0.5 text-[11px] text-white">
            {duration}
          </span>
        )}
        <span className="absolute right-2 bottom-2 rounded bg-primary px-1.5 py-0.5 text-[11px] font-medium text-white">
          {kind} • {size}
        </span>
      </div>
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="truncate text-text-muted">{fileName}</span>
        <button
          type="button"
          onClick={onPreview}
          className="shrink-0 text-primary hover:underline"
        >
          {t('common.preview')}
        </button>
      </div>
    </div>
  );
}
