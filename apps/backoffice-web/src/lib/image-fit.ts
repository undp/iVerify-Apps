/** What the API takes for the default thumbnail: PNG, JPEG or WebP, up to 2 MB and 6,000 px a side. */
export const THUMBNAIL_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
export const THUMBNAIL_MAX_BYTES = 2 * 1024 * 1024;
export const THUMBNAIL_MAX_SIDE = 6000;
/** Narrower than this looks soft when it is shown as a card or shared */
export const THUMBNAIL_MIN_WIDTH = 1200;

export type ImageProblem = 'type' | 'size' | 'small' | 'large' | 'unreadable';

export interface ImageSize {
  width: number;
  height: number;
}

/** The size of a picture, or null where the browser cannot read it (then the API still checks it). */
export async function readImageSize(file: Blob): Promise<ImageSize | null> {
  if (typeof createImageBitmap !== 'function') return null;
  try {
    const bitmap = await createImageBitmap(file);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    return null;
  }
}

/** What is wrong with the file as a default thumbnail, or null when it can be used. */
export async function thumbnailProblem(
  file: File,
): Promise<ImageProblem | null> {
  if (!THUMBNAIL_TYPES.includes(file.type)) return 'type';
  if (file.size > THUMBNAIL_MAX_BYTES) return 'size';
  const size = await readImageSize(file);
  if (typeof createImageBitmap === 'function' && !size) return 'unreadable';
  if (size) {
    if (size.width < THUMBNAIL_MIN_WIDTH) return 'small';
    if (
      size.width > THUMBNAIL_MAX_SIDE ||
      size.height > THUMBNAIL_MAX_SIDE
    ) {
      return 'large';
    }
  }
  return null;
}

/** Whether a picture of this size already has the shape, as far as whole pixels allow. */
export const hasShape = (
  size: ImageSize,
  width: number,
  height: number,
): boolean => {
  const wanted = width / height;
  const actual = size.width / size.height;
  const tolerance = 1 / Math.min(size.width, size.height) + 0.005;
  return Math.abs(actual - wanted) / wanted <= tolerance;
};

const encode = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.92));

/**
 * Cuts the picture to the shape, from its middle, the way the previews show it. A picture that has the shape already is
 * sent as it is. Where the browser cannot cut it the file is returned unchanged, and the API tells the person.
 */
export async function cropToShape(
  file: File,
  width: number,
  height: number,
): Promise<File> {
  const size = await readImageSize(file);
  if (!size || hasShape(size, width, height)) return file;
  if (typeof createImageBitmap !== 'function') return file;

  const bitmap = await createImageBitmap(file);
  try {
    const wanted = width / height;
    const cutWidth = Math.min(size.width, Math.round(size.height * wanted));
    const cutHeight = Math.min(size.height, Math.round(cutWidth / wanted));
    const canvas = document.createElement('canvas');
    canvas.width = cutWidth;
    canvas.height = cutHeight;
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(
      bitmap,
      Math.floor((size.width - cutWidth) / 2),
      Math.floor((size.height - cutHeight) / 2),
      cutWidth,
      cutHeight,
      0,
      0,
      cutWidth,
      cutHeight,
    );
    // Cutting can make a PNG larger than the limit; WebP keeps it small
    for (const type of [file.type, 'image/webp']) {
      const blob = await encode(canvas, type);
      if (blob && blob.type === type && blob.size <= THUMBNAIL_MAX_BYTES) {
        return new File([blob], file.name, { type });
      }
    }
    return file;
  } finally {
    bitmap.close();
  }
}
