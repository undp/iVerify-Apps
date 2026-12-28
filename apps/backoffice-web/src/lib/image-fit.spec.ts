import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cropStoryPicture,
  cropToShape,
  STORY_PICTURE_MAX_BYTES,
  THUMBNAIL_MAX_BYTES,
} from './image-fit';

const MB = 1024 * 1024;

/**
 * jsdom decodes and draws nothing, so the browser's parts are faked. A picture is a file whose text starts with its
 * size ("2000x2000;"), which the fake decoder reads; the fake canvas writes the size of the cut the same way.
 */
const picture = (
  name: string,
  width: number,
  height: number,
  type = 'image/png',
) => new File([`${width}x${height};`], name, { type });

const sizeOf = async (blob: Blob) => {
  const text = await new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(blob);
  });
  const found = /^(\d+)x(\d+);/.exec(text);
  if (!found) throw new Error('not a picture');
  return { width: Number(found[1]), height: Number(found[2]) };
};

/** What the fake canvas produces for each type, in bytes. */
let encodedBytes: Record<string, number>;
const drawn: number[][] = [];

beforeEach(() => {
  encodedBytes = { 'image/png': 1000, 'image/jpeg': 1000, 'image/webp': 1000 };
  drawn.length = 0;
  vi.stubGlobal('createImageBitmap', async (blob: Blob) => ({
    ...(await sizeOf(blob)),
    close: vi.fn(),
  }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    (() => ({
      drawImage: (_bitmap: unknown, ...area: number[]) => drawn.push(area),
    })) as never,
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
    this: HTMLCanvasElement,
    callback: BlobCallback,
    type?: string,
  ) {
    const wanted = type ?? 'image/png';
    const head = `${this.width}x${this.height};`;
    callback(
      new Blob([head.padEnd(encodedBytes[wanted] ?? head.length, ' ')], {
        type: wanted,
      }),
    );
  } as never);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('cropToShape', () => {
  it('cuts a square picture to 16:9 from its middle', async () => {
    const cut = await cropToShape(picture('square.png', 2000, 2000), 16, 9);
    expect(await sizeOf(cut)).toEqual({ width: 2000, height: 1125 });
    // x, y, width and height of the part taken, then where it is drawn
    expect(drawn[0]).toEqual([0, 437, 2000, 1125, 0, 0, 2000, 1125]);
    expect(cut.name).toBe('square.png');
    expect(cut.type).toBe('image/png');
  });

  it('cuts a tall picture to 16:9 from its middle', async () => {
    const cut = await cropToShape(
      picture('tall.jpg', 1000, 3000, 'image/jpeg'),
      16,
      9,
    );
    expect(await sizeOf(cut)).toEqual({ width: 1000, height: 563 });
    expect(drawn[0].slice(0, 4)).toEqual([0, 1218, 1000, 563]);
  });

  it('cuts a wide picture to a tall shape from its middle', async () => {
    const cut = await cropToShape(picture('wide.png', 3000, 1000), 9, 16);
    expect(await sizeOf(cut)).toEqual({ width: 563, height: 1000 });
    expect(drawn[0].slice(0, 4)).toEqual([1218, 0, 563, 1000]);
  });

  it('sends a picture that has the shape already as it is', async () => {
    const original = picture('wide.png', 1920, 1080);
    expect(await cropToShape(original, 16, 9)).toBe(original);
    expect(drawn).toHaveLength(0);
  });

  it('keeps to the 2 MB of the default thumbnail unless a larger limit is given', async () => {
    encodedBytes = {
      'image/png': 3 * MB,
      'image/jpeg': 3 * MB,
      'image/webp': 3 * MB,
    };
    const original = picture('big.jpg', 2000, 2000, 'image/jpeg');
    expect(await cropToShape(original, 16, 9)).toBe(original);
    const cut = await cropToShape(original, 16, 9, STORY_PICTURE_MAX_BYTES);
    expect(cut).not.toBe(original);
    expect(await sizeOf(cut)).toEqual({ width: 2000, height: 1125 });
    expect(THUMBNAIL_MAX_BYTES).toBe(2 * MB);
  });

  it('shrinks a cut larger than 6,000 pixels a side, keeping the shape', async () => {
    const cut = await cropToShape(picture('huge.png', 7000, 7000), 16, 9);
    expect(await sizeOf(cut)).toEqual({ width: 6000, height: 3375 });
    // The whole cut is drawn into the smaller canvas
    expect(drawn[0]).toEqual([0, 1531, 7000, 3938, 0, 0, 6000, 3375]);
  });

  it('turns a PNG that grows past the limit into WebP', async () => {
    encodedBytes = {
      'image/png': 6 * MB,
      'image/jpeg': 1000,
      'image/webp': 2 * MB,
    };
    const cut = await cropToShape(
      picture('chart.png', 2000, 2000),
      16,
      9,
      STORY_PICTURE_MAX_BYTES,
    );
    expect(cut.type).toBe('image/webp');
    expect(await sizeOf(cut)).toEqual({ width: 2000, height: 1125 });
  });
});

describe('cropStoryPicture', () => {
  it('accepts a square and a tall picture and gives them the shape', async () => {
    const square = await cropStoryPicture(picture('a.png', 1500, 1500), 16, 9);
    expect(square && (await sizeOf(square))).toEqual({
      width: 1500,
      height: 844,
    });
    const tall = await cropStoryPicture(picture('b.png', 800, 2400), 16, 9);
    expect(tall && (await sizeOf(tall))).toEqual({ width: 800, height: 450 });
  });

  it('follows the shape it is given, so a changed shape applies to new pictures', async () => {
    const original = picture('a.png', 1600, 900);
    expect(await cropStoryPicture(original, 16, 9)).toBe(original);
    const square = await cropStoryPicture(original, 1, 1);
    expect(square && (await sizeOf(square))).toEqual({
      width: 900,
      height: 900,
    });
  });

  it('keeps a picture that is already the right shape, whatever its size', async () => {
    const original = picture('a.png', 160, 90);
    expect(await cropStoryPicture(original, 16, 9)).toBe(original);
  });

  it('allows up to 5 MB after the cut', async () => {
    encodedBytes = {
      'image/png': 4 * MB,
      'image/jpeg': 4 * MB,
      'image/webp': 4 * MB,
    };
    const cut = await cropStoryPicture(picture('a.png', 2000, 2000), 16, 9);
    expect(cut && (await sizeOf(cut))).toEqual({ width: 2000, height: 1125 });
  });

  it('says so with null when the cut will not fit in 5 MB', async () => {
    encodedBytes = {
      'image/png': 9 * MB,
      'image/jpeg': 9 * MB,
      'image/webp': 9 * MB,
    };
    expect(
      await cropStoryPicture(picture('a.png', 2000, 2000), 16, 9),
    ).toBeNull();
  });

  it('says so with null for a picture of the right shape that is over 5 MB', async () => {
    const heavy = new File(['1920x1080;'.padEnd(5 * MB + 1, ' ')], 'a.png', {
      type: 'image/png',
    });
    expect(await cropStoryPicture(heavy, 16, 9)).toBeNull();
  });

  it('leaves it to the API where the browser cannot read pictures', async () => {
    vi.stubGlobal('createImageBitmap', undefined);
    const original = picture('a.png', 2000, 2000);
    expect(await cropStoryPicture(original, 16, 9)).toBe(original);
  });

  it('leaves it to the API when the browser cannot read this file', async () => {
    vi.stubGlobal('createImageBitmap', async () => {
      throw new Error('cannot decode');
    });
    const original = picture('a.png', 2000, 2000);
    expect(await cropStoryPicture(original, 16, 9)).toBe(original);
  });
});
