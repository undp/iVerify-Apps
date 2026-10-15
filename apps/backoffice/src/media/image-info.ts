import { deflateSync } from 'node:zlib';

/** The image types a story picture or the default thumbnail can have. */
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];

export interface ImageInfo {
  mimeType: ImageType;
  width: number;
  height: number;
}

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

function pngSize(data: Buffer): [number, number] | null {
  // The signature is followed by the IHDR chunk: length, "IHDR", then width and height
  if (
    data.length < 24 ||
    !data.subarray(0, 8).equals(PNG_SIGNATURE) ||
    data.subarray(12, 16).toString('latin1') !== 'IHDR'
  ) {
    return null;
  }
  return [data.readUInt32BE(16), data.readUInt32BE(20)];
}

function jpegSize(data: Buffer): [number, number] | null {
  if (data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8) return null;
  let at = 2;
  while (at + 9 < data.length) {
    if (data[at] !== 0xff) return null;
    const marker = data[at + 1];
    // Markers without a length
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    if (
      marker === 0xd8 ||
      marker === 0x01 ||
      (marker >= 0xd0 && marker <= 0xd7)
    ) {
      at += 2;
      continue;
    }
    const length = data.readUInt16BE(at + 2);
    // Start-of-frame markers carry the size (not DHT, JPG and DAC, which sit between them)
    const isFrame =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc;
    if (isFrame) return [data.readUInt16BE(at + 7), data.readUInt16BE(at + 5)];
    at += 2 + length;
  }
  return null;
}

function webpSize(data: Buffer): [number, number] | null {
  if (
    data.length < 30 ||
    data.subarray(0, 4).toString('latin1') !== 'RIFF' ||
    data.subarray(8, 12).toString('latin1') !== 'WEBP'
  ) {
    return null;
  }
  switch (data.subarray(12, 16).toString('latin1')) {
    case 'VP8 ':
      return [data.readUInt16LE(26) & 0x3fff, data.readUInt16LE(28) & 0x3fff];
    case 'VP8L': {
      const bits = data.readUInt32LE(21);
      return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
    }
    case 'VP8X':
      return [data.readUIntLE(24, 3) + 1, data.readUIntLE(27, 3) + 1];
    default:
      return null;
  }
}

/**
 * Reads the type and size of an image from its first bytes, without decoding it. Gives null when the
 * bytes are not a PNG, JPEG or WebP image whose header can be read.
 */
export function inspectImage(data: Buffer): ImageInfo | null {
  const candidates: [ImageType, [number, number] | null][] = [
    ['image/png', pngSize(data)],
    ['image/jpeg', jpegSize(data)],
    ['image/webp', webpSize(data)],
  ];
  for (const [mimeType, size] of candidates) {
    if (size && size[0] > 0 && size[1] > 0) {
      return { mimeType, width: size[0], height: size[1] };
    }
  }
  return null;
}

/** Whether a width and a height have the given ratio, give or take a pixel's rounding. */
export function hasAspectRatio(
  width: number,
  height: number,
  ratioWidth: number,
  ratioHeight: number,
): boolean {
  const wanted = ratioWidth / ratioHeight;
  const actual = width / height;
  // A crop to whole pixels can be off by under one pixel on the shorter side
  const tolerance = 1 / Math.min(width, height) + 0.005;
  return Math.abs(actual - wanted) / wanted <= tolerance;
}

/** A PNG of one flat colour, small however large it is. Used for the delivered default thumbnail. */
export function solidPng(
  width: number,
  height: number,
  [red, green, blue]: [number, number, number],
): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (bytes: Buffer): number => {
    let c = 0xffffffff;
    for (const byte of bytes) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, body: Buffer): Buffer => {
    const typed = Buffer.concat([Buffer.from(type, 'latin1'), body]);
    const out = Buffer.alloc(12 + body.length);
    out.writeUInt32BE(body.length, 0);
    typed.copy(out, 4);
    out.writeUInt32BE(crc(typed), 8 + body.length);
    return out;
  };

  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bits per channel
  header[9] = 2; // colour type: RGB

  const row = Buffer.alloc(1 + width * 3); // a filter byte (0) and the pixels
  for (let x = 0; x < width; x++) {
    row[1 + x * 3] = red;
    row[2 + x * 3] = green;
    row[3 + x * 3] = blue;
  }
  const rows = Buffer.alloc(row.length * height);
  for (let y = 0; y < height; y++) row.copy(rows, y * row.length);

  return Buffer.concat([
    PNG_SIGNATURE,
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** The file extension for an image type. */
export const extensionOf = (mimeType: string): string =>
  mimeType === 'image/jpeg'
    ? 'jpg'
    : mimeType === 'image/webp'
      ? 'webp'
      : 'png';
