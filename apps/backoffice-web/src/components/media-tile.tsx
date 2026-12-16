import { Play } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isInternalAddress, useProtectedFile } from '../api/protected-file';
import { formatSize } from '../features/story-workspace/evidence';
import {
  fileNameOf,
  IMAGE,
  isWebAddress,
  kindOf,
  VIDEO,
} from '../lib/attachments';

/**
 * An attachment of an intake: a dark frame with the picture in it when it is an image, a play button when it is a
 * video, its type at the lower right and, under it, its file name with a Preview link that opens it in a new tab.
 * A picture on the web is drawn from its address, sent without a referrer and left out when it will not load; a video
 * is not played here, and a link is only a link.
 */
export function MediaTile({
  address,
  duration,
  size: givenSize,
}: {
  address: string;
  duration?: string;
  size?: string;
}) {
  const { t } = useTranslation();
  const [broken, setBroken] = useState(false);
  // A file the tipline kept is read from the API with the access token, and shown as it is
  const kept = useProtectedFile(isInternalAddress(address) ? address : null);
  const internal = isInternalAddress(address);
  // A file this API keeps is known by its size once it has been read
  const size = givenSize ?? (kept?.size ? formatSize(kept.size) : undefined);
  const video = kept
    ? kept.type.startsWith('video/')
    : VIDEO.test(fileNameOf(address));
  const kind = kept
    ? kept.saveAs
      ? (kept.saveAs.split('.')[1]?.toUpperCase() ?? t('common.file'))
      : (kept.type.split('/')[0] || 'file').toUpperCase()
    : internal
      ? t('common.file')
      : kindOf(address);
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-line bg-white p-3">
      <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-md bg-gradient-to-b from-slate-800 to-slate-900">
        {kept?.type.startsWith('image/') && (
          <img
            src={kept.url}
            alt=""
            className="absolute inset-0 size-full object-contain"
          />
        )}
        {!kept &&
          isWebAddress(address) &&
          IMAGE.test(fileNameOf(address)) &&
          !broken && (
            <img
              src={address}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setBroken(true)}
              className="absolute inset-0 size-full object-contain"
            />
          )}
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
          {kind}
          {size && ` • ${size}`}
        </span>
      </div>
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="truncate text-text-muted" title={address}>
          {internal ? t('common.sentToTipline') : fileNameOf(address)}
        </span>
        {kept && (
          <a
            href={kept.url}
            download={kept.saveAs}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 text-primary hover:underline"
          >
            {t('common.preview')}
          </a>
        )}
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
