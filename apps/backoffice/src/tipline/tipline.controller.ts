import {
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Res,
} from '@nestjs/common';
import { mediaKey } from '@iverify/backoffice-db';
import { AuthUser } from '../common/auth-user';
import { CurrentUser, RequireAnyPermission } from '../common/decorators';
import { ImageResponse, sendImage } from '../common/upload';
import { ObjectStorage } from '../storage/object-storage';
import { StoriesService } from '../stories/stories.service';

/**
 * The files people sent to a tipline. The triage service runs the bots and keeps those files in the bucket; staff
 * see them here, next to the intake they came with and on the story made from it.
 */
@Controller('tipline')
export class TiplineController {
  constructor(
    private readonly storage: ObjectStorage,
    private readonly stories: StoriesService,
  ) {}

  /**
   * A file someone sent to the tipline: for those who may see intakes, and for those who may see a story whose claim it
   * came with.
   */
  @RequireAnyPermission('intake.view', 'story.view')
  @Get('media/:id')
  async media(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Res() response: ImageResponse,
  ): Promise<void> {
    if (
      !user.permissions.includes('intake.view') &&
      !(await this.stories.seesClaimFile(id, user))
    ) {
      throw new ForbiddenException('You do not have permission to do this');
    }
    const file = await this.storage.get(mediaKey(id));
    if (!file) throw new NotFoundException('File not found');
    sendImage(
      response,
      { data: file.data, mimeType: file.mimeType, updatedAt: new Date() },
      // Who may read it changes (a story is given to someone else), so it is asked for each time
      { isPublic: false, noStore: true },
    );
  }
}
