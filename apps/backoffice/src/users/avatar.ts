import { BadRequestException } from '@nestjs/common';

export const MAX_AVATAR_BYTES = 512 * 1024;
export const AVATAR_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

/** Whether the first bytes are those of the kind of image the file says it is, so a renamed file is refused. */
function looksLike(type: string, data: Buffer): boolean {
  switch (type) {
    case 'image/png':
      return data.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    case 'image/jpeg':
      return data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
    case 'image/webp':
      return (
        data.subarray(0, 4).toString('latin1') === 'RIFF' &&
        data.subarray(8, 12).toString('latin1') === 'WEBP'
      );
    default:
      return false;
  }
}

/** Refuses a picture that is not a PNG, JPEG or WebP, is empty or is too large. Returns the type to keep. */
export function checkAvatar(data: Buffer, mimeType: string): string {
  const type = mimeType.split(';')[0].trim().toLowerCase();
  if (!(AVATAR_MIME_TYPES as readonly string[]).includes(type)) {
    throw new BadRequestException(
      'The picture must be a PNG, JPEG or WebP image',
    );
  }
  if (!data.length) throw new BadRequestException('The picture file is empty');
  if (data.length > MAX_AVATAR_BYTES) {
    throw new BadRequestException(
      `The picture must be at most ${MAX_AVATAR_BYTES / 1024} KB`,
    );
  }
  if (!looksLike(type, data)) {
    throw new BadRequestException(
      'The file is not the kind of image it says it is',
    );
  }
  return type;
}

/** Where a person's picture is read, or null when they have none. The time makes a new picture a new address. */
export const avatarUrlOf = (user: {
  id: string;
  avatarUpdatedAt?: Date | null;
}): string | null =>
  user.avatarUpdatedAt
    ? `/users/${user.id}/avatar?v=${user.avatarUpdatedAt.getTime()}`
    : null;
