import { Controller, Get, NotFoundException, Param, Res } from '@nestjs/common';
import { mediaKey } from '@iverify/backoffice-db';
import { RequirePermissions } from '../common/decorators';
import { ImageResponse, sendImage } from '../common/upload';
import { ObjectStorage } from '../storage/object-storage';

/**
 * The files people sent to a tipline. The triage service runs the bots and keeps those files in the bucket; staff
 * see them here, next to the intake they came with.
 */
@Controller('tipline')
export class TiplineController {
  constructor(private readonly storage: ObjectStorage) {}

  /** A file someone sent to the tipline, for those who may see intakes. */
  @RequirePermissions('intake.view')
  @Get('media/:id')
  async media(
    @Param('id') id: string,
    @Res() response: ImageResponse,
  ): Promise<void> {
    const file = await this.storage.get(mediaKey(id));
    if (!file) throw new NotFoundException('File not found');
    sendImage(
      response,
      { data: file.data, mimeType: file.mimeType, updatedAt: new Date() },
      { isPublic: false },
    );
  }
}
