import {
  File as FileIcon,
  FileText,
  Image as ImageIcon,
  Link as LinkIcon,
  Mic,
  Video,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

const ICONS: Record<string, typeof FileIcon> = {
  image: ImageIcon,
  audio: Mic,
  video: Video,
  document: FileText,
  file: FileIcon,
};

/** The address of a link without its scheme and a trailing slash, to read it at a glance. */
const shortLink = (address: string): string =>
  address.replace(/^https?:\/\//i, '').replace(/\/$/, '');

/**
 * What to show for an intake that came with no text: what it came with instead. A file says what it is ("Audio file
 * received", "Image received" ...) with a small icon; several files say how many; a link says so and shows the link.
 * In muted italic type, so it is plain that this is not what the person wrote. `kinds` is what the API says each file
 * is, in the order of the files. An intake with neither files nor a link has nothing to say here.
 */
export function NoDescription({
  kinds,
  url,
}: {
  kinds: string[];
  url?: string | null;
}) {
  const { t } = useTranslation();
  if (!kinds.length && !url) return null;
  const kind = kinds.length === 1 ? kinds[0] : 'file';
  const Icon = ICONS[kind] ?? FileIcon;
  return (
    <span className="text-text-muted italic">
      {kinds.length > 0 && (
        <span className="inline-flex items-center gap-1.5">
          <Icon aria-hidden="true" className="size-3.5 shrink-0" />
          {kinds.length === 1
            ? t(`intake.noDescription.${ICONS[kind] ? kind : 'file'}`)
            : t('intake.noDescription.files', { count: kinds.length })}
        </span>
      )}
      {kinds.length > 0 && url && ' · '}
      {url && (
        <span className="inline-flex items-baseline gap-1.5">
          <LinkIcon
            aria-hidden="true"
            className="size-3.5 shrink-0 self-center"
          />
          {t('intake.noDescription.link')}
          <span className="font-normal break-all not-italic">
            {shortLink(url)}
          </span>
        </span>
      )}
    </span>
  );
}
