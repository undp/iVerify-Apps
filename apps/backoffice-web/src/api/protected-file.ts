import { useEffect, useState } from 'react';
import { authorised } from '../features/story-workspace/story-image';
import { TEXT_IMAGE_ADDRESSES } from '../lib/text-images';

/** An address on this API (`/tipline/media/...`), as opposed to a web address from outside. */
export const isInternalAddress = (address: string): boolean =>
  address.startsWith('/') && !address.startsWith('//');

/**
 * The types a browser shows without running anything. A type ending in `+xml` is left out, as a browser reads it as a
 * page that can hold scripts.
 */
const SHOWN_AS_IS =
  /^(image\/(jpeg|png|webp|gif|avif|bmp)|audio\/[\w.-]+|video\/[\w.-]+|application\/pdf)$/;

/** The endings of documents people send, so that a saved one can still be opened by its program. */
const SAVED_ENDINGS: Record<string, string> = {
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation':
    'pptx',
  'application/vnd.oasis.opendocument.text': 'odt',
  'application/rtf': 'rtf',
  'application/zip': 'zip',
  'text/plain': 'txt',
  'text/csv': 'csv',
};

/**
 * The local address made for a file belongs to this app, so a page or an SVG picture opened from it would run as the app,
 * with the person's sign-in. What someone sent to a tipline has the type they gave it, so a file of any other type than the
 * ones above is handed over as plain bytes, which a browser only saves, under `saveAs`. The type is given without its
 * parameters, so there is nothing in it for a browser to read another way.
 */
function harmless(file: Blob): { file: Blob; saveAs?: string } {
  const given = file.type.split(';')[0].trim().toLowerCase();
  const shown = SHOWN_AS_IS.test(given);
  const type = shown ? given : 'application/octet-stream';
  const ending = SAVED_ENDINGS[given];
  return {
    file: type === file.type ? file : new Blob([file], { type }),
    ...(shown ? {} : { saveAs: ending ? `file.${ending}` : 'file' }),
  };
}

/**
 * A file the API keeps and only shows to someone signed in. An <img> or a link cannot send the access token, so the
 * file is fetched here and shown from a local address, which is given back when the address changes or the screen is
 * left. Resolves to null while loading, and when it cannot be read.
 */
export function useProtectedFile(
  address: string | null,
): { url: string; type: string; size: number; saveAs?: string } | null {
  const [loaded, setLoaded] = useState<{
    from: string;
    url: string;
    type: string;
    size: number;
    saveAs?: string;
  } | null>(null);
  useEffect(() => {
    if (!address) return;
    let made: string | null = null;
    let current = true;
    void (async () => {
      try {
        const response = await authorised(address, {});
        if (!response.ok || !current) return;
        const { file: blob, saveAs } = harmless(await response.blob());
        made = URL.createObjectURL(blob);
        if (current)
          setLoaded({
            from: address,
            url: made,
            type: blob.type,
            size: blob.size,
            saveAs,
          });
        else URL.revokeObjectURL(made);
      } catch {
        // the file is a nicety here: without it the tile stays plain
      }
    })();
    return () => {
      current = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [address]);
  return address && loaded?.from === address
    ? {
        url: loaded.url,
        type: loaded.type,
        size: loaded.size,
        saveAs: loaded.saveAs,
      }
    : null;
}

/**
 * The pictures a text shows, each with a local address to draw it from, by the address the text has for it. Those that
 * are still loading, or cannot be read, are not there.
 */
export function useTextPictures(html: string): Record<string, string> {
  const wanted = [...new Set(html.match(TEXT_IMAGE_ADDRESSES) ?? [])].join(' ');
  const [loaded, setLoaded] = useState<{
    for: string;
    pictures: Record<string, string>;
  }>({ for: '', pictures: {} });
  useEffect(() => {
    if (!wanted) return;
    const made: string[] = [];
    let current = true;
    void (async () => {
      const found = await Promise.all(
        wanted.split(' ').map(async (address) => {
          try {
            const response = await authorised(address, {});
            if (!response.ok || !current) return null;
            const url = URL.createObjectURL(
              harmless(await response.blob()).file,
            );
            made.push(url);
            return [address, url] as const;
          } catch {
            return null;
          }
        }),
      );
      if (current) {
        setLoaded({
          for: wanted,
          pictures: Object.fromEntries(found.filter((entry) => !!entry)),
        });
      } else {
        made.forEach((url) => URL.revokeObjectURL(url));
      }
    })();
    return () => {
      current = false;
      made.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [wanted]);
  return loaded.for === wanted ? loaded.pictures : {};
}
