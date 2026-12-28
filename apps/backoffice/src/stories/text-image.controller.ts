import { Controller, Get, Param, Post, Req, Res } from '@nestjs/common';
import { AuthUser } from '../common/auth-user';
import { Caller } from '../common/caller';
import {
  CurrentCaller,
  CurrentUser,
  RequirePermissions,
} from '../common/decorators';
import {
  ImageResponse,
  readBody,
  sendImage,
  UploadRequest,
} from '../common/upload';
import { StoriesService } from './stories.service';
import { TEXT_IMAGE_MAX_BYTES } from './text-images';

/**
 * A picture placed in the text of a report. It travels as the body of a plain HTTP request with its type as
 * Content-Type, and reading it needs the permission to read the story, because the story may not be public yet.
 */
@Controller('stories')
export class TextImageController {
  constructor(private readonly stories: StoriesService) {}

  @RequirePermissions('story.view')
  @Get(':id/text-images/:imageId')
  async read(
    @Param('id') id: string,
    @Param('imageId') imageId: string,
    @CurrentUser() user: AuthUser,
    @Res() response: ImageResponse,
  ): Promise<void> {
    const file = await this.stories.textImage(id, imageId, user);
    sendImage(
      response,
      { data: file.data, mimeType: file.mimeType, updatedAt: new Date() },
      { isPublic: false },
    );
  }

  /** Keeps a picture for the text of a story and answers the address to put in the text. */
  @RequirePermissions('story.edit')
  @Post(':id/text-images')
  async add(
    @Param('id') id: string,
    @Req() request: UploadRequest,
    @CurrentCaller() by: Caller,
  ) {
    const mimeType = String(request.headers['content-type'] ?? '').split(
      ';',
    )[0];
    const data = await readBody(
      request,
      TEXT_IMAGE_MAX_BYTES,
      `The picture must be at most ${TEXT_IMAGE_MAX_BYTES / (1024 * 1024)} MB`,
    );
    return { url: await this.stories.addTextImage(id, data, mimeType, by) };
  }
}
