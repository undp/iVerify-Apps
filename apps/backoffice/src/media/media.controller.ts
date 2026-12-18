import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  Param,
  Put,
  Req,
  Res,
} from '@nestjs/common';
import { Caller } from '../common/caller';
import {
  CurrentCaller,
  CurrentUser,
  RequirePermissions,
} from '../common/decorators';
import { AuthUser } from '../common/auth-user';
import {
  ImageResponse,
  readBody,
  sendImage,
  UploadRequest,
} from '../common/upload';
import {
  MAX_STORY_IMAGE_BYTES,
  MAX_THUMBNAIL_BYTES,
  MediaService,
} from './media.service';

const contentTypeOf = (request: UploadRequest): string => {
  const mimeType = String(request.headers['content-type'] ?? '');
  if (!mimeType.startsWith('image/')) {
    throw new BadRequestException(
      'Send the image file as the body, with its image type as the Content-Type',
    );
  }
  return mimeType;
};

const megabytes = (bytes: number) => bytes / (1024 * 1024);

/**
 * A story's picture. Images travel over plain HTTP rather than GraphQL: the file is the body of
 * `PUT /stories/:id/image` with its image type as Content-Type, and the story's `imageUrl` points at
 * the `GET` route. The picture belongs to a story that may not be public yet, so reading it needs
 * the same permission as reading the story.
 */
@Controller('stories')
export class StoryImageController {
  constructor(private readonly media: MediaService) {}

  @RequirePermissions('story.view')
  @Get(':id/image')
  async image(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Res() response: ImageResponse,
  ) {
    const image = await this.media.getStoryImage(id, user);
    sendImage(response, image, { isPublic: false });
  }

  @RequirePermissions('story.edit')
  @Put(':id/image')
  async setImage(
    @Param('id') id: string,
    @Req() request: UploadRequest,
    @CurrentCaller() by: Caller,
  ) {
    const mimeType = contentTypeOf(request);
    const data = await readBody(
      request,
      MAX_STORY_IMAGE_BYTES,
      `The picture must be at most ${megabytes(MAX_STORY_IMAGE_BYTES)} MB`,
    );
    const updatedAt = await this.media.setStoryImage(id, data, mimeType, by);
    return { imageUrl: `/stories/${id}/image?v=${updatedAt.getTime()}` };
  }

  @RequirePermissions('story.edit')
  @Delete(':id/image')
  async removeImage(@Param('id') id: string, @CurrentCaller() by: Caller) {
    await this.media.removeStoryImage(id, by);
    return { imageUrl: null };
  }
}

/** The default thumbnail, used for a story that has no picture. */
@Controller('settings/stories')
export class StorySettingsController {
  constructor(private readonly media: MediaService) {}

  /** Any signed-in user can see it: it is what a story without a picture looks like. */
  @Get('thumbnail')
  async thumbnail(@Res() response: ImageResponse) {
    sendImage(response, await this.media.getThumbnail(), { isPublic: false });
  }

  /** Puts the thumbnail that shipped with the installation back. */
  @RequirePermissions('config.manage')
  @Delete('thumbnail')
  async resetThumbnail(@CurrentCaller() by: Caller) {
    const view = await this.media.resetThumbnail(by);
    return { thumbnailUrl: view.thumbnailUrl };
  }

  /** Replaces the thumbnail; it is never removed, only replaced or put back to the delivered one. */
  @RequirePermissions('config.manage')
  @Put('thumbnail')
  async setThumbnail(
    @Req() request: UploadRequest,
    @CurrentCaller() by: Caller,
  ) {
    const mimeType = contentTypeOf(request);
    const data = await readBody(
      request,
      MAX_THUMBNAIL_BYTES,
      `The thumbnail must be at most ${megabytes(MAX_THUMBNAIL_BYTES)} MB`,
    );
    const view = await this.media.setThumbnail(data, mimeType, by);
    return { thumbnailUrl: view.thumbnailUrl };
  }
}
