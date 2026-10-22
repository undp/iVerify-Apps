/**
 * A person's picture, made ready to send: cut to a square from the middle and brought down to at most `size` pixels, so
 * that a photo from a phone is a few dozen kilobytes, not several megabytes. Sent as WebP where the browser can make
 * one, JPEG otherwise.
 */
export async function squarePicture(file: Blob, size = 256): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const target = Math.min(size, side);
  const canvas = document.createElement('canvas');
  canvas.width = target;
  canvas.height = target;
  const context = canvas.getContext('2d');
  if (!context)
    throw new Error('The picture cannot be prepared in this browser');
  context.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    target,
    target,
  );
  bitmap.close();
  const made = (type: string) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.9));
  const webp = await made('image/webp');
  const blob = webp?.type === 'image/webp' ? webp : await made('image/jpeg');
  if (!blob) throw new Error('The picture cannot be prepared in this browser');
  return blob;
}
