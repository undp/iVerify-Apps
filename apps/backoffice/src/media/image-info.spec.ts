import {
  extensionOf,
  hasAspectRatio,
  inspectImage,
  solidPng,
} from './image-info';

/** A JPEG made only of the parts the reader looks at: the start, a comment, a frame header. */
const jpeg = (width: number, height: number): Buffer => {
  const comment = Buffer.from([0xff, 0xfe, 0x00, 0x04, 0x68, 0x69]);
  const frame = Buffer.alloc(19);
  frame.set([0xff, 0xc0, 0x00, 0x11, 0x08]);
  frame.writeUInt16BE(height, 5);
  frame.writeUInt16BE(width, 7);
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    comment,
    frame,
    Buffer.alloc(8),
  ]);
};

const webp = (
  kind: 'VP8 ' | 'VP8L' | 'VP8X',
  width: number,
  height: number,
) => {
  const data = Buffer.alloc(40);
  data.write('RIFF', 0, 'latin1');
  data.write('WEBP', 8, 'latin1');
  data.write(kind, 12, 'latin1');
  if (kind === 'VP8 ') {
    data.writeUInt16LE(width, 26);
    data.writeUInt16LE(height, 28);
  } else if (kind === 'VP8L') {
    data[20] = 0x2f;
    data.writeUInt32LE(((height - 1) << 14) | (width - 1), 21);
  } else {
    data.writeUIntLE(width - 1, 24, 3);
    data.writeUIntLE(height - 1, 27, 3);
  }
  return data;
};

describe('inspectImage', () => {
  it('reads a PNG', () => {
    expect(inspectImage(solidPng(160, 90, [1, 2, 3]))).toEqual({
      mimeType: 'image/png',
      width: 160,
      height: 90,
    });
  });

  it('reads a JPEG, skipping the segments before the frame header', () => {
    expect(inspectImage(jpeg(1280, 720))).toEqual({
      mimeType: 'image/jpeg',
      width: 1280,
      height: 720,
    });
  });

  it.each(['VP8 ', 'VP8L', 'VP8X'] as const)(
    'reads a WebP of kind %s',
    (kind) => {
      expect(inspectImage(webp(kind, 640, 360))).toEqual({
        mimeType: 'image/webp',
        width: 640,
        height: 360,
      });
    },
  );

  it.each([
    ['text', Buffer.from('hello, this is not an image at all')],
    ['an SVG', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')],
    ['nothing', Buffer.alloc(0)],
    ['a cut-off PNG', solidPng(10, 10, [0, 0, 0]).subarray(0, 14)],
    ['a JPEG with no frame header', Buffer.from([0xff, 0xd8, 0xff, 0xd9])],
  ])('gives null for %s', (_name, data) => {
    expect(inspectImage(data)).toBeNull();
  });
});

describe('hasAspectRatio', () => {
  it('accepts an exact ratio and a crop that is a pixel off', () => {
    expect(hasAspectRatio(1600, 900, 16, 9)).toBe(true);
    expect(hasAspectRatio(1601, 900, 16, 9)).toBe(true);
    expect(hasAspectRatio(1000, 1000, 1, 1)).toBe(true);
  });

  it('refuses another shape', () => {
    expect(hasAspectRatio(1600, 1200, 16, 9)).toBe(false);
    expect(hasAspectRatio(900, 1600, 16, 9)).toBe(false);
  });
});

describe('solidPng', () => {
  it('makes a small, valid image however large it is', () => {
    const data = solidPng(1280, 720, [200, 200, 200]);
    expect(data.length).toBeLessThan(10_000);
    expect(inspectImage(data)).toMatchObject({ width: 1280, height: 720 });
  });
});

describe('extensionOf', () => {
  it('names the file extension of each type', () => {
    expect(extensionOf('image/jpeg')).toBe('jpg');
    expect(extensionOf('image/png')).toBe('png');
    expect(extensionOf('image/webp')).toBe('webp');
  });
});
