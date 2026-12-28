import {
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
import { CurrentCaller } from '../common/decorators';
import {
  ImageResponse,
  readBody,
  sendImage,
  UploadRequest,
} from '../common/upload';
import { MAX_AVATAR_BYTES } from './avatar';
import { UsersService } from './users.service';

/**
 * People's pictures are image files, so they travel over plain HTTP rather than GraphQL. A person sends their own as the
 * body of `PUT /users/me/avatar` with its image type as Content-Type; `avatarUrl` on the user points at the `GET` that
 * serves it, to anyone signed in (the pictures show next to names on the screens).
 */
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get(':id/avatar')
  async avatar(
    @Param('id', ParseUUIDPipe) id: string,
    @Res() response: ImageResponse,
  ) {
    sendImage(response, await this.users.getAvatar(id), { isPublic: false });
  }

  @Put('me/avatar')
  async setAvatar(@Req() request: UploadRequest, @CurrentCaller() by: Caller) {
    const data = await readBody(
      request,
      MAX_AVATAR_BYTES,
      `The picture must be at most ${MAX_AVATAR_BYTES / 1024} KB`,
    );
    const user = await this.users.setAvatar(
      by.user.id,
      data,
      String(request.headers['content-type'] ?? ''),
      by,
    );
    return { avatarUrl: this.users.avatarUrlOf(user) };
  }

  @Delete('me/avatar')
  async removeAvatar(@CurrentCaller() by: Caller) {
    const user = await this.users.removeAvatar(by.user.id, by);
    return { avatarUrl: this.users.avatarUrlOf(user) };
  }
}
