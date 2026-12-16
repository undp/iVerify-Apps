import { PayloadTooLargeException } from '@nestjs/common';

/** The parts of the request an upload reads: its headers and its body as a stream of chunks. */
export interface UploadRequest extends AsyncIterable<Buffer> {
  headers: Record<string, string | string[] | undefined>;
}

/** The parts of the response used to send an image. */
export interface ImageResponse {
  setHeader(name: string, value: string): void;
  end(body: Buffer): void;
}

/**
 * Reads the whole body, giving up as soon as it is larger than the limit. `tooLarge` is the message
 * the caller sees when it is.
 */
export async function readBody(
  request: UploadRequest,
  limit: number,
  tooLarge: string,
): Promise<Buffer> {
  const declared = Number(request.headers['content-length']);
  if (declared > limit) throw new PayloadTooLargeException(tooLarge);

  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > limit) throw new PayloadTooLargeException(tooLarge);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** The headers for sending an image that a browser may keep, but never run. */
export function sendImage(
  response: ImageResponse,
  image: { data: Buffer; mimeType: string; updatedAt: Date },
  /** `noStore` for a file whose reader is checked on every request: no copy is kept to be shown without asking */
  options: { isPublic: boolean; noStore?: boolean },
): void {
  response.setHeader('Content-Type', image.mimeType);
  // The address carries the time the image was set, so a changed image is a new address
  response.setHeader(
    'Cache-Control',
    options.noStore
      ? 'private, no-store'
      : options.isPublic
        ? 'public, max-age=31536000, immutable'
        : 'private, max-age=31536000, immutable',
  );
  response.setHeader('Last-Modified', image.updatedAt.toUTCString());
  // An image opened on its own must not be able to run anything
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  );
  response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  response.end(image.data);
}
