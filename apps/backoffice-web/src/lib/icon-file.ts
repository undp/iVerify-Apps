/** What a verdict icon has to be, the same as the API checks when it is saved. */
export const ICON_TYPES = [
  'image/svg+xml',
  'image/png',
  'image/jpeg',
  'image/webp',
];
export const ICON_MAX_BYTES = 256 * 1024;
export const ICON_MIN_SIDE = 96;

/** Why an icon file was refused: its type, its weight, a picture that is not square or that is too small, or one that cannot be read. */
export type IconProblem = 'type' | 'size' | 'shape' | 'small' | 'unreadable';

/** The width and height an SVG says it has (its view box, or its width and height), or null when it says nothing. */
export function svgSize(text: string): [number, number] | null {
  const root = /<svg\b[^>]*>/i.exec(text)?.[0];
  if (!root) return null;
  const box =
    /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*["']/i.exec(
      root,
    );
  if (box) return [Number(box[1]), Number(box[2])];
  const width = /\swidth\s*=\s*["']([\d.]+)(?:px)?["']/i.exec(root);
  const height = /\sheight\s*=\s*["']([\d.]+)(?:px)?["']/i.exec(root);
  return width && height ? [Number(width[1]), Number(height[1])] : null;
}

const readText = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });

const pictureSize = (file: File): Promise<[number, number] | null> =>
  new Promise((resolve) => {
    const address = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(address);
      resolve([image.naturalWidth, image.naturalHeight]);
    };
    image.onerror = () => {
      URL.revokeObjectURL(address);
      resolve(null);
    };
    image.src = address;
  });

/**
 * Looks at a file chosen as a verdict icon before anything is saved: an SVG or a PNG, JPEG or WebP picture of at most
 * 256 KB, square, and a picture at least 96 pixels a side. Resolves to what is wrong with it, or null when it is fine.
 */
export async function checkIcon(file: File): Promise<IconProblem | null> {
  if (!ICON_TYPES.includes(file.type)) return 'type';
  if (file.size > ICON_MAX_BYTES) return 'size';
  if (file.type === 'image/svg+xml') {
    const size = svgSize(await readText(file));
    return size && size[0] !== size[1] ? 'shape' : null;
  }
  const size = await pictureSize(file);
  if (!size) return 'unreadable';
  if (size[0] !== size[1]) return 'shape';
  return size[0] < ICON_MIN_SIDE ? 'small' : null;
}
