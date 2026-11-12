import { authorised, failure } from '../story-workspace/story-image';

/** Sets the icon of a verdict; the API checks the type and the size. */
export async function uploadVerdictIcon(
  verdictId: string,
  file: File,
): Promise<void> {
  const response = await authorised(
    `/verdicts/${encodeURIComponent(verdictId)}/icon`,
    { method: 'PUT', headers: { 'Content-Type': file.type }, body: file },
  );
  if (!response.ok) throw await failure(response);
}

export async function removeVerdictIcon(verdictId: string): Promise<void> {
  const response = await authorised(
    `/verdicts/${encodeURIComponent(verdictId)}/icon`,
    { method: 'DELETE' },
  );
  if (!response.ok) throw await failure(response);
}

/** Puts the thumbnail that came with the installation back. */
export async function resetDefaultThumbnail(): Promise<void> {
  const response = await authorised('/settings/stories/thumbnail', {
    method: 'DELETE',
  });
  if (!response.ok) throw await failure(response);
}

/** Sets the picture used for a story that has none; it has to be cut to the shape that is saved. */
export async function uploadDefaultThumbnail(file: File): Promise<void> {
  const response = await authorised('/settings/stories/thumbnail', {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file,
  });
  if (!response.ok) throw await failure(response);
}
