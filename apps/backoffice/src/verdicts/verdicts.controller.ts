import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  PayloadTooLargeException,
  Put,
  Req,
  Res,
} from '@nestjs/common';
import { Caller } from '../common/caller';
import {
  CurrentCaller,
  Public,
  RequirePermissions,
} from '../common/decorators';
import { MAX_ICON_BYTES, VerdictsService } from './verdicts.service';

/** The parts of the request the upload reads: its headers and its body as a stream of chunks. */
interface UploadRequest extends AsyncIterable<Buffer> {
  headers: Record<string, string | string[] | undefined>;
}

/** The parts of the response used to send an image. */
interface ImageResponse {
  setHeader(name: string, value: string): void;
  end(body: Buffer): void;
}

/** Reads the whole body, giving up as soon as it is larger than the limit. */
async function readBody(request: UploadRequest, limit: number) {
  const declared = Number(request.headers['content-length']);
  if (declared > limit) throw tooLarge();

  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > limit) throw tooLarge();
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

const tooLarge = () =>
  new PayloadTooLargeException(
    `The icon must be at most ${MAX_ICON_BYTES / 1024} KB`,
  );

/**
 * Verdict icons are image files, so they travel over plain HTTP rather than GraphQL: the admin sends
 * the file as the body of `PUT /verdicts/:id/icon` with its image type as Content-Type, and the
 * verdict's `iconUrl` points at the public `GET` route that serves it.
 */
@Controller('verdicts')
export class VerdictsController {
  constructor(private readonly verdicts: VerdictsService) {}

  /** Public so that an <img> tag on a published page can load it. */
  @Public()
  @Get(':id/icon')
  async icon(
    @Param('id', ParseUUIDPipe) id: string,
    @Res() response: ImageResponse,
  ) {
    const icon = await this.verdicts.getIcon(id);
    response.setHeader('Content-Type', icon.mimeType);
    // The address carries the time the icon was set, so a changed icon is a new address
    response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    response.setHeader('Last-Modified', icon.updatedAt.toUTCString());
    // An SVG opened on its own must not be able to run anything
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    );
    response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    response.end(icon.data);
  }

  @RequirePermissions('config.manage')
  @Put(':id/icon')
  async setIcon(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: UploadRequest,
    @CurrentCaller() by: Caller,
  ) {
    const mimeType = String(request.headers['content-type'] ?? '');
    if (!mimeType.startsWith('image/')) {
      throw new BadRequestException(
        'Send the image file as the body, with its image type as the Content-Type',
      );
    }
    const data = await readBody(request, MAX_ICON_BYTES);
    const view = await this.verdicts.setIcon(id, data, mimeType, by);
    return { iconUrl: view.iconUrl };
  }

  @RequirePermissions('config.manage')
  @Delete(':id/icon')
  async removeIcon(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentCaller() by: Caller,
  ) {
    const view = await this.verdicts.removeIcon(id, by);
    return { iconUrl: view.iconUrl };
  }
}
