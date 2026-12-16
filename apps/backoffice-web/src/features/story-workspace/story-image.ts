import { useEffect, useState } from 'react';
import { refreshSession } from '../../auth/refresh';
import { session } from '../../auth/session';
import { apiAddress, GraphqlError } from '../../graphql/transport';
import { evidenceFileType } from './evidence';

/** Sends a request to a file route of the API with the access token, refreshing it once if it has expired. */
export async function authorised(
  path: string,
  init: RequestInit,
): Promise<Response> {
  const send = () =>
    fetch(apiAddress(path), {
      ...init,
      headers: {
        ...init.headers,
        Authorization: `Bearer ${session.accessToken() ?? ''}`,
      },
    });
  let response: Response;
  try {
    response = await send();
    if (response.status === 401) {
      await refreshSession();
      response = await send();
    }
  } catch (error) {
    if (error instanceof GraphqlError) throw error;
    throw new GraphqlError('The server cannot be reached', 'NETWORK');
  }
  return response;
}

export async function failure(response: Response): Promise<GraphqlError> {
  let message = `Request failed with HTTP ${response.status}`;
  try {
    const body = (await response.json()) as { message?: string | string[] };
    if (body.message) {
      message = Array.isArray(body.message)
        ? body.message.join(', ')
        : body.message;
    }
  } catch {
    // not JSON: keep the generic sentence
  }
  const code =
    response.status === 403
      ? 'FORBIDDEN'
      : response.status === 413
        ? 'PAYLOAD_TOO_LARGE'
        : undefined;
  return new GraphqlError(message, code);
}

/**
 * The picture of a story. Fetching it needs the access token, which an <img> cannot send, so it is fetched here and
 * shown from a local address that is given back when the picture changes or the screen is left.
 */
export function useStoryPicture(
  imageUrl: string | null | undefined,
): string | null {
  // The address of the picture fetched last and the local address made for it
  const [loaded, setLoaded] = useState<{ from: string; url: string } | null>(
    null,
  );
  useEffect(() => {
    if (!imageUrl) return;
    let made: string | null = null;
    let current = true;
    void (async () => {
      try {
        const response = await authorised(imageUrl, {});
        if (!response.ok || !current) return;
        made = URL.createObjectURL(await response.blob());
        if (current) setLoaded({ from: imageUrl, url: made });
        else URL.revokeObjectURL(made);
      } catch {
        // the picture is a nicety here: without it the placeholder stays
      }
    })();
    return () => {
      current = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [imageUrl]);
  return imageUrl && loaded?.from === imageUrl ? loaded.url : null;
}

/** Sets the picture of a story; the API checks the type, the size and that it has the configured shape (the screen cuts it to the shape before this). */
export async function uploadStoryPicture(
  storyId: string,
  file: File,
): Promise<string> {
  const response = await authorised(
    `/stories/${encodeURIComponent(storyId)}/image`,
    {
      method: 'PUT',
      headers: { 'Content-Type': file.type },
      body: file,
    },
  );
  if (!response.ok) throw await failure(response);
  return ((await response.json()) as { imageUrl: string }).imageUrl;
}

export async function removeStoryPicture(storyId: string): Promise<void> {
  const response = await authorised(
    `/stories/${encodeURIComponent(storyId)}/image`,
    {
      method: 'DELETE',
    },
  );
  if (!response.ok) throw await failure(response);
}

/** Keeps a file with a reference of a story; the API checks the type and the size. */
export async function uploadEvidenceFile(
  storyId: string,
  referenceId: string,
  file: File,
): Promise<void> {
  const response = await authorised(
    `/stories/${encodeURIComponent(storyId)}/evidence/${encodeURIComponent(referenceId)}?name=${encodeURIComponent(file.name)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': evidenceFileType(file) },
      body: file,
    },
  );
  if (!response.ok) throw await failure(response);
}

/** Keeps a picture for the text of a report; answers the address the text is to hold. */
export async function uploadTextPicture(
  storyId: string,
  file: File,
): Promise<string> {
  const response = await authorised(
    `/stories/${encodeURIComponent(storyId)}/text-images`,
    { method: 'POST', headers: { 'Content-Type': file.type }, body: file },
  );
  if (!response.ok) throw await failure(response);
  return ((await response.json()) as { url: string }).url;
}

export async function removeEvidenceFile(
  storyId: string,
  referenceId: string,
): Promise<void> {
  const response = await authorised(
    `/stories/${encodeURIComponent(storyId)}/evidence/${encodeURIComponent(referenceId)}`,
    { method: 'DELETE' },
  );
  if (!response.ok) throw await failure(response);
}
