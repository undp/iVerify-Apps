import { authorised, failure } from '../features/story-workspace/story-image';

/** Keeps the signed-in person's own picture; the API checks the type and the size. */
export async function uploadAvatar(picture: Blob): Promise<void> {
  const response = await authorised('/users/me/avatar', {
    method: 'PUT',
    headers: { 'Content-Type': picture.type },
    body: picture,
  });
  if (!response.ok) throw await failure(response);
}

export async function deleteAvatar(): Promise<void> {
  const response = await authorised('/users/me/avatar', { method: 'DELETE' });
  if (!response.ok) throw await failure(response);
}
