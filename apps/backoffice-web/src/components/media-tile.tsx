import { Play } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from './cx';
import { ImageSearch } from './image-search';
import { isInternalAddress, useProtectedFile } from '../api/protected-file';
import { formatSize } from '../features/story-workspace/evidence';
import {
  AUDIO,
  fileNameOf,
  IMAGE,
  isWebAddress,
  kindOf,
  PLAYABLE_VIDEO,
  VIDEO,
} from '../lib/attachments';

/**
 * An attachment of an intake: a dark frame with the picture in it when it is an image and a player when it is a video or
 * a recording, its type at the corner and, under it, its file name with a Preview link that opens it (a PDF too) in a new
 * tab. A picture on the web is drawn from its address, sent without a referrer and left out when it will not load; a video
 * or a recording on the web is asked for only when the person presses play, and a link is only a link.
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
  const name = fileNameOf(address);
  // What can be played: a kept file says by its type, one on the web by the ending of its name
  const player = kept
    ? kept.type.startsWith('video/')
      ? 'video'
      : kept.type.startsWith('audio/')
        ? 'audio'
        : null
    : isWebAddress(address)
      ? PLAYABLE_VIDEO.test(name)
        ? 'video'
        : AUDIO.test(name)
          ? 'audio'
          : null
      : null;
  // A video no browser plays keeps the play mark, as a sign of what it is
  const videoMark = !player && !kept && VIDEO.test(name);
  const source = kept?.url ?? address;
  // Only an image can be searched for: a private one by the file that was read, one on the web by its address
  const image = internal
    ? !!kept?.type.startsWith('image/')
    : isWebAddress(address) && IMAGE.test(name);
  const preload = kept ? 'metadata' : 'none';
  const kind = kept
    ? kept.saveAs
      ? (kept.saveAs.split('.')[1]?.toUpperCase() ?? t('common.file'))
      : kept.type === 'application/pdf'
        ? 'PDF'
        : kept.type.split('/')[0].toUpperCase()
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
        {player === 'video' && (
          <video
            controls
            preload={preload}
            src={source}
            aria-label={internal ? t('common.sentToTipline') : name}
            className="absolute inset-0 size-full"
          />
        )}
        {player === 'audio' && (
          <audio
            controls
            preload={preload}
            src={source}
            aria-label={internal ? t('common.sentToTipline') : name}
            className="w-full px-3"
          />
        )}
        {videoMark && (
          <span className="flex size-10 items-center justify-center rounded-full bg-white/25 text-white">
            <Play aria-hidden="true" className="size-4 fill-current" />
          </span>
        )}
        {duration && (
          <span className="absolute bottom-2 left-2 rounded bg-black/70 px-1.5 py-0.5 text-[11px] text-white">
            {duration}
          </span>
        )}
        {/* Above the player's own buttons when there is one */}
        <span
          className={cx(
            'absolute right-2 rounded bg-primary px-1.5 py-0.5 text-[11px] font-medium text-white',
            player ? 'top-2' : 'bottom-2',
          )}
        >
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
      {image &&
        (internal ? (
          kept && <ImageSearch file={kept} />
        ) : (
          <ImageSearch address={address} />
        ))}
    </div>
  );
}
