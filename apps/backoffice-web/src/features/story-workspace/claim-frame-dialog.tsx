import { Film } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useProtectedFile } from '../../api/protected-file';
import { Button } from '../../components/button';
import { Dialog } from '../../components/dialog';

/** One file of the claim, with the button that takes the picture (or the frame being shown) as the story's picture. */
function ClaimMedia({
  address,
  busy,
  onUse,
}: {
  address: string;
  busy: boolean;
  onUse: (file: File) => void;
}) {
  const { t } = useTranslation();
  const kept = useProtectedFile(address);
  const video = useRef<HTMLVideoElement>(null);

  if (!kept) {
    return <p className="text-sm text-text-muted">{t('common.loading')}</p>;
  }
  const isVideo = kept.type.startsWith('video/');
  const isImage = kept.type.startsWith('image/');
  if (!isVideo && !isImage) {
    return <p className="text-sm text-text-muted">{t('claimFrame.cannot')}</p>;
  }

  const captureFrame = () => {
    const element = video.current;
    if (!element || !element.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = element.videoWidth;
    canvas.height = element.videoHeight;
    canvas.getContext('2d')?.drawImage(element, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (blob)
          onUse(new File([blob], 'claim-frame.jpg', { type: 'image/jpeg' }));
      },
      'image/jpeg',
      0.92,
    );
  };

  return (
    <div className="flex flex-col gap-3">
      {isVideo ? (
        <video
          ref={video}
          src={kept.url}
          controls
          preload="metadata"
          className="max-h-80 w-full rounded-lg bg-black"
        />
      ) : (
        <img
          src={kept.url}
          alt=""
          className="max-h-80 w-full rounded-lg border border-line object-contain"
        />
      )}
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-text-muted">
          {t(isVideo ? 'claimFrame.videoHint' : 'claimFrame.imageHint')}
        </p>
        <Button
          size="sm"
          loading={busy}
          onClick={() => {
            if (isVideo) {
              captureFrame();
              return;
            }
            void fetch(kept.url)
              .then((response) => response.blob())
              .then((blob) =>
                onUse(new File([blob], 'claim-image', { type: blob.type })),
              );
          }}
        >
          {t(isVideo ? 'claimFrame.useFrame' : 'claimFrame.useImage')}
        </Button>
      </div>
    </div>
  );
}

/**
 * "Use frame from claim": shows the photos and videos the claim came with (the ones the tipline kept), and makes the
 * picture of the story from one: the photo itself, or the frame of the video at the moment it is paused.
 */
export function ClaimFrameDialog({
  open,
  media,
  busy,
  onClose,
  onUse,
}: {
  open: boolean;
  media: string[];
  busy: boolean;
  onClose: () => void;
  onUse: (file: File) => void;
}) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const address = media[Math.min(index, media.length - 1)];
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && !busy && onClose()}
      locked={busy}
      size="lg"
      title={t('claimFrame.title')}
      icon={<Film />}
      footer={
        <Button variant="secondary" disabled={busy} onClick={onClose}>
          {t('common.cancel')}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        {media.length > 1 && (
          <div className="flex gap-2">
            {media.map((item, position) => (
              <Button
                key={item}
                size="sm"
                variant={position === index ? 'primary' : 'secondary'}
                onClick={() => setIndex(position)}
              >
                {t('claimFrame.file', { n: position + 1 })}
              </Button>
            ))}
          </div>
        )}
        {address && (
          <ClaimMedia
            key={address}
            address={address}
            busy={busy}
            onUse={onUse}
          />
        )}
      </div>
    </Dialog>
  );
}
