import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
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
import {
  ImageResponse,
  readBody,
  sendImage,
  UploadRequest,
} from '../common/upload';
import { MAX_ICON_BYTES, VerdictsService } from './verdicts.service';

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
    sendImage(response, icon, { isPublic: true });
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
    const data = await readBody(
      request,
      MAX_ICON_BYTES,
      `The icon must be at most ${MAX_ICON_BYTES / 1024} KB`,
    );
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
