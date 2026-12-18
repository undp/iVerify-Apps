import {
  Body,
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Post,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBody,
  ApiTags,
  ApiProperty,
  ApiSecurity,
  ApiExcludeEndpoint,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AppService } from './app.service';
import { FilesInterceptor } from '@nestjs/platform-express';
import { AuthService } from '@iverify/auth';
import { JwtOrApiKeyAuthGuard } from './guards/jwt-or-apikey-auth.guard';

class SubmitStoryDto {
  @ApiProperty()
  url: string;

  @ApiProperty()
  content: string;

  @ApiProperty()
  secret?: string;

  @ApiProperty({
    type: 'array',
    items: {
      type: 'string',
      format: 'binary',
    },
    required: false,
  })
  files?: any[];

  @ApiProperty()
  email: string;
}

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private authService: AuthService,
  ) {}

  @Post('submit-story')
  @ApiTags('Submit story')
  @UseGuards(JwtOrApiKeyAuthGuard)
  @ApiBody({ type: SubmitStoryDto })
  @ApiBearerAuth('jwt')
  @ApiSecurity('api-key')
  @UseInterceptors(
    FilesInterceptor('files', 5, {
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  async submitStory(@Body() body, @UploadedFiles() files: any) {
    const { url, content, email } = body;
    // const secretEnv = process.env.SECRET_ENV || '1v3r1fy';
    // if(secret !== secretEnv ) return new HttpException('Not authorized.', 403);
    try {
      return await this.appService.createItemFromWp(url, content, files, email);
    } catch (e) {
      // Thrown, not returned: a tip that was not kept has to look like a failure to whoever sent it
      throw new HttpException(
        e.message,
        e.status >= 400 && e.status < 600 ? e.status : 500,
      );
    }
  }

  @Get('get-token')
  @ApiExcludeEndpoint()
  @ApiTags('Get Submit Story Token')
  async generateToken() {
    const token = await this.authService.createSubmitStoryToken();
    return { token };
  }
  // test end point for UW
  // @Get('radio-messages')
  // @ApiTags('Radio Messages')
  // async testRadioMessages(){
  //   try{
  //     const created: number = await this.appService.pullRadioMessages();
  //     return created;
  //     console.log('Items created: ', created);
  // } catch(e){
  //     throw new HttpException(e.message, 500);
  // }

  // }
}
