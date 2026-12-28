import { Injectable, Logger } from '@nestjs/common';
import { mediaKey } from '@iverify/backoffice-db';
import { ObjectStorage } from '../storage/object-storage';

/** What an attachment is, for the lists to say when an intake came with a file and no text. */
export type AttachmentKind = 'image' | 'audio' | 'video' | 'document' | 'file';

const DOCUMENT_TYPES = [
  'application/pdf',
  'application/msword',
  'application/rtf',
  'application/vnd.ms-excel',
  'application/vnd.ms-powerpoint',
  'application/vnd.oasis.opendocument',
  'application/vnd.openxmlformats-officedocument',
];

/** The kind of a file from the type it was stored with. */
export function kindOfMime(mimeType: string): AttachmentKind {
  const type = mimeType.toLowerCase().split(';')[0].trim();
  if (type.startsWith('image/')) return 'image';
  if (type.startsWith('audio/')) return 'audio';
  if (type.startsWith('video/')) return 'video';
  if (
    type.startsWith('text/') ||
    DOCUMENT_TYPES.some((known) => type.startsWith(known))
  ) {
    return 'document';
  }
  return 'file';
}

const BY_ENDING: [RegExp, AttachmentKind][] = [
  [/\.(png|jpe?g|gif|webp|avif|bmp|heic)$/i, 'image'],
  [/\.(mp3|ogg|oga|opus|m4a|aac|wav|amr|weba)$/i, 'audio'],
  [/\.(mp4|mov|webm|m4v|avi|3gp)$/i, 'video'],
  [/\.(pdf|docx?|xlsx?|pptx?|txt|csv|rtf|odt)$/i, 'document'],
];

/** What the address itself says: the `?kind=` a tipline file carries, or the ending of the name of a file on the web. */
export function kindFromAddress(address: string): AttachmentKind | null {
  const hinted = /[?&]kind=([a-z]+)$/.exec(address)?.[1];
  if (hinted === 'image' || hinted === 'sticker') return 'image';
  if (hinted === 'audio' || hinted === 'video' || hinted === 'document') {
    return hinted;
  }
  let name = address;
  try {
    name = new URL(address).pathname;
  } catch {
    // not a web address: the whole text is looked at
  }
  return BY_ENDING.find(([ending]) => ending.test(name))?.[1] ?? null;
}

/** The id of a tipline file in its address (`/tipline/media/<id>`), or null for any other address. */
const tiplineFileId = (address: string): string | null => {
  const found = /^\/tipline\/media\/([^?]+)/.exec(address)?.[1];
  if (!found) return null;
  try {
    return decodeURIComponent(found);
  } catch {
    return null;
  }
};

/**
 * Tells what each attachment of an intake is. The address often says (a hint on a tipline file, the ending of a file name
 * on the web); a tipline file kept before the hint existed is asked of the bucket, by its stored type and without reading
 * the file. A file never changes, so the answer is remembered. When nothing can tell, it is just a file, and a bucket that
 * cannot be reached does not stop a list from being shown.
 */
@Injectable()
export class AttachmentKindsService {
  private readonly logger = new Logger(AttachmentKindsService.name);
  private readonly known = new Map<string, AttachmentKind>();

  constructor(private readonly storage: ObjectStorage) {}

  async of(addresses: string[]): Promise<AttachmentKind[]> {
    return Promise.all(addresses.map((address) => this.one(address)));
  }

  private async one(address: string): Promise<AttachmentKind> {
    const cached = this.known.get(address);
    if (cached) return cached;
    const said = kindFromAddress(address);
    if (said) return this.remember(address, said);

    const id = tiplineFileId(address);
    if (!id || !this.storage.isConfigured()) return 'file';
    try {
      const mimeType = await this.storage.mimeType(mediaKey(id));
      // A file that is not there yet may still arrive: not remembered
      return mimeType ? this.remember(address, kindOfMime(mimeType)) : 'file';
    } catch (error) {
      this.logger.warn(
        `Could not tell what kind of file ${address} is: ${(error as Error).message}`,
      );
      return 'file';
    }
  }

  private remember(address: string, kind: AttachmentKind): AttachmentKind {
    this.known.set(address, kind);
    return kind;
  }
}
