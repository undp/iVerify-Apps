import { useEffect, useState } from 'react';
import { authorised } from '../features/story-workspace/story-image';

/** An address on this API (`/tipline/media/...`), as opposed to a web address from outside. */
export const isInternalAddress = (address: string): boolean =>
  address.startsWith('/') && !address.startsWith('//');

/**
 * A file the API keeps and only shows to someone signed in. An <img> or a link cannot send the access token, so the
 * file is fetched here and shown from a local address, which is given back when the address changes or the screen is
 * left. Resolves to null while loading, and when it cannot be read.
 */
export function useProtectedFile(
  address: string | null,
): { url: string; type: string; size: number } | null {
  const [loaded, setLoaded] = useState<{
    from: string;
    url: string;
    type: string;
    size: number;
  } | null>(null);
  useEffect(() => {
    if (!address) return;
    let made: string | null = null;
    let current = true;
    void (async () => {
      try {
        const response = await authorised(address, {});
        if (!response.ok || !current) return;
        const blob = await response.blob();
        made = URL.createObjectURL(blob);
        if (current)
          setLoaded({
            from: address,
            url: made,
            type: blob.type,
            size: blob.size,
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
    ? { url: loaded.url, type: loaded.type, size: loaded.size }
    : null;
}
