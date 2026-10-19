import { Play } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { fileNameOf, isWebAddress, kindOf, VIDEO } from '../lib/attachments';

/**
 * An attachment of an intake: a dark frame, a play button when it is a video, its type at the lower right and,
 * under it, its file name with a Preview link that opens it in a new tab. The picture itself is not drawn: the
 * addresses come from outside, and opening one from the back office is a choice the person makes.
 */
export function MediaTile({
  address,
  duration,
  size,
}: {
  address: string;
  duration?: string;
  size?: string;
}) {
  const { t } = useTranslation();
  const video = VIDEO.test(fileNameOf(address));
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-line bg-white p-3">
      <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-md bg-gradient-to-b from-slate-800 to-slate-900">
        {video && (
          <span className="flex size-10 items-center justify-center rounded-full bg-white/25 text-white">
            <Play aria-hidden="true" className="size-4 fill-current" />
          </span>
        )}
        {duration && (
          <span className="absolute bottom-2 left-2 rounded bg-black/70 px-1.5 py-0.5 text-[11px] text-white">
            {duration}
          </span>
        )}
        <span className="absolute right-2 bottom-2 rounded bg-primary px-1.5 py-0.5 text-[11px] font-medium text-white">
          {kindOf(address)}
          {size && ` • ${size}`}
        </span>
      </div>
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="truncate text-text-muted" title={address}>
          {fileNameOf(address)}
        </span>
        {isWebAddress(address) && (
          <a
            href={address}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 text-primary hover:underline"
          >
            {t('common.preview')}
          </a>
        )}
      </div>
    </div>
  );
}
