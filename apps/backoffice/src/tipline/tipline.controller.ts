import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppConfig } from '../config/configuration';
import {
  Public,
  RequirePermissions,
  SkipRateLimit,
} from '../common/decorators';
import { ImageResponse, sendImage } from '../common/upload';
import { ObjectStorage } from '../storage/object-storage';
import { mediaKey, TiplineBotService } from './tipline-bot.service';
import { WhatsAppClient } from './whatsapp-client';

/** Whether `signature` (the X-Hub-Signature-256 header) is the HMAC of the body made with the app secret. */
export function signatureMatches(
  rawBody: Buffer | undefined,
  signature: string | undefined,
  secret: string,
): boolean {
  if (!rawBody || !signature?.startsWith('sha256=')) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest();
  const given = Buffer.from(signature.slice('sha256='.length), 'hex');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

interface WebhookRequest {
  rawBody?: Buffer;
}

interface TextResponse {
  status(code: number): TextResponse;
  type(type: string): TextResponse;
  send(body: string): void;
}

/**
 * What Meta calls for the WhatsApp tipline: once to check the address (GET), then for every message (POST, signed
 * with the app's secret). It has no sign-in, so the signature is what makes a call believable. A call is always
 * answered with 200 once it is believed, so that Meta does not send the same messages again.
 */
@Controller('tipline')
export class TiplineController {
  constructor(
    private readonly bot: TiplineBotService,
    private readonly whatsapp: WhatsAppClient,
    private readonly storage: ObjectStorage,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  @Public()
  @SkipRateLimit()
  @Get('whatsapp/webhook')
  verify(
    @Query('hub.mode') mode: string | undefined,
    @Query('hub.verify_token') token: string | undefined,
    @Query('hub.challenge') challenge: string | undefined,
    @Res() response: TextResponse,
  ): void {
    const { verifyToken } = this.config.get('tipline', {
      infer: true,
    }).whatsapp;
    if (!this.whatsapp.isConfigured()) {
      throw new NotFoundException('The WhatsApp tipline is not set up');
    }
    if (mode !== 'subscribe' || !token || token !== verifyToken) {
      throw new ForbiddenException('The verify token does not match');
    }
    response
      .status(200)
      .type('text/plain')
      .send(challenge ?? '');
  }

  @Public()
  @SkipRateLimit()
  @HttpCode(200)
  @Post('whatsapp/webhook')
  async receive(
    @Req() request: WebhookRequest,
    @Headers('x-hub-signature-256') signature: string | undefined,
    @Body() body: unknown,
  ): Promise<{ received: true }> {
    if (!this.whatsapp.isConfigured()) {
      throw new NotFoundException('The WhatsApp tipline is not set up');
    }
    const { appSecret } = this.config.get('tipline', {
      infer: true,
    }).whatsapp;
    if (!signatureMatches(request.rawBody, signature, appSecret as string)) {
      throw new UnauthorizedException('The signature does not match');
    }
    await this.bot.handlePayload(body);
    return { received: true };
  }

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
