import { BadRequestException } from '@nestjs/common';
import { avatarUrlOf, checkAvatar, MAX_AVATAR_BYTES } from './avatar';

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47]),
  Buffer.alloc(20),
]);
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(20)]);
const webp = Buffer.concat([
  Buffer.from('RIFF'),
  Buffer.alloc(4),
  Buffer.from('WEBP'),
  Buffer.alloc(8),
]);

describe('checkAvatar', () => {
  it('accepts a PNG, a JPEG and a WebP, and gives back the type to keep', () => {
    expect(checkAvatar(png, 'image/png')).toBe('image/png');
    expect(checkAvatar(jpeg, 'IMAGE/JPEG; charset=binary')).toBe('image/jpeg');
    expect(checkAvatar(webp, 'image/webp')).toBe('image/webp');
  });

  it('refuses other types, such as an SVG, which can carry scripts', () => {
    expect(() => checkAvatar(png, 'image/svg+xml')).toThrow(
      BadRequestException,
    );
    expect(() => checkAvatar(png, 'application/pdf')).toThrow(
      /PNG, JPEG or WebP/,
    );
  });

  it('refuses an empty file and one that is too large', () => {
    expect(() => checkAvatar(Buffer.alloc(0), 'image/png')).toThrow(/empty/);
    expect(() =>
      checkAvatar(
        Buffer.concat([png, Buffer.alloc(MAX_AVATAR_BYTES)]),
        'image/png',
      ),
    ).toThrow(/at most 512 KB/);
  });

  it('refuses a file that is not the image it says it is', () => {
    expect(() => checkAvatar(jpeg, 'image/png')).toThrow(
      /not the kind of image/,
    );
    expect(() =>
      checkAvatar(Buffer.from('<svg onload=alert(1)>'), 'image/webp'),
    ).toThrow(/not the kind of image/);
  });
});

describe('avatarUrlOf', () => {
  it('is null without a picture, and carries the time so a new picture is a new address', () => {
    expect(avatarUrlOf({ id: 'u1', avatarUpdatedAt: null })).toBeNull();
    expect(avatarUrlOf({ id: 'u1' })).toBeNull();
    expect(
      avatarUrlOf({ id: 'u1', avatarUpdatedAt: new Date(1790000000000) }),
    ).toBe('/users/u1/avatar?v=1790000000000');
  });
});
