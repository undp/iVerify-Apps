import {
  Controller,
  Delete,
  Get,
  Param,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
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
import { LARGEST_EVIDENCE_FILE } from './evidence';
import { StoriesService } from './stories.service';
import { toStoryType } from './dto/stories.types';

/**
 * The file (photo, video, recording or PDF) kept with a reference of a story. Like a story's picture it travels as the body of a plain HTTP
 * request with its type as Content-Type (the name of the file in `?name=`), and reading it needs the permission to
 * read the story, because the story may not be public yet.
 */
@Controller('stories')
export class EvidenceController {
  constructor(private readonly stories: StoriesService) {}

  @RequirePermissions('story.view')
  @Get(':id/evidence/:referenceId')
  async read(
    @Param('id') id: string,
    @Param('referenceId') referenceId: string,
    @CurrentUser() user: AuthUser,
    @Res() response: ImageResponse,
  ): Promise<void> {
    const file = await this.stories.evidenceFile(id, referenceId, user);
    sendImage(
      response,
      { data: file.data, mimeType: file.mimeType, updatedAt: new Date() },
      { isPublic: false },
    );
  }

  @RequirePermissions('story.edit')
  @Put(':id/evidence/:referenceId')
  async put(
    @Param('id') id: string,
    @Param('referenceId') referenceId: string,
    @Query('name') name: string | undefined,
    @Req() request: UploadRequest,
    @CurrentCaller() by: Caller,
  ) {
    const mimeType = String(request.headers['content-type'] ?? '').split(
      ';',
    )[0];
    const data = await readBody(
      request,
      LARGEST_EVIDENCE_FILE,
      `The file must be at most ${LARGEST_EVIDENCE_FILE / (1024 * 1024)} MB`,
    );
    const view = await this.stories.attachEvidenceFile(
      id,
      referenceId,
      { data, mimeType, name: name ?? '' },
      by,
    );
    return {
      fileUrl: toStoryType(view).evidence.find(
        (item) => item.id === referenceId,
      )?.fileUrl,
    };
  }

  @RequirePermissions('story.edit')
  @Delete(':id/evidence/:referenceId')
  async remove(
    @Param('id') id: string,
    @Param('referenceId') referenceId: string,
    @CurrentCaller() by: Caller,
  ) {
    await this.stories.removeEvidenceFile(id, referenceId, by);
    return { fileUrl: null };
  }
}
