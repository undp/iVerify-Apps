import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  NotFoundException,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { BackofficeStores } from '../backoffice/backoffice-stores';
import { TriageConfig } from '../config';
import { MessengerBotService } from './messenger-bot.service';
import { MessengerClient } from './messenger-client';
import { TiplineBotService } from './tipline-bot.service';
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
 * What Meta calls for the WhatsApp tipline, at /triage/tipline/whatsapp/webhook, and for the Messenger tipline, at
 * /triage/tipline/messenger/webhook: once to check the address (GET), then for every message (POST, signed with the
 * app's secret). It has no sign-in, so the signature is what makes a call
 * believable. A call is always answered with 200 once it is believed, so that Meta does not send the same messages
 * again. The bot needs the back office as the intake target, since that is where the claims are recorded.
 */
@ApiExcludeController()
@Controller('tipline')
export class TiplineController {
  constructor(
    private readonly bot: TiplineBotService,
    private readonly messengerBot: MessengerBotService,
    private readonly whatsapp: WhatsAppClient,
    private readonly messenger: MessengerClient,
    private readonly backoffice: BackofficeStores,
    private readonly config: TriageConfig,
  ) {}

  @Get('whatsapp/webhook')
  verify(
    @Query('hub.mode') mode: string | undefined,
    @Query('hub.verify_token') token: string | undefined,
    @Query('hub.challenge') challenge: string | undefined,
    @Res() response: TextResponse,
  ): void {
    this.assertSetUp('WhatsApp', this.whatsapp.isConfigured());
    this.verifyAddress(
      this.config.whatsapp.verifyToken,
      mode,
      token,
      challenge,
      response,
    );
  }

  @Get('messenger/webhook')
  verifyMessenger(
    @Query('hub.mode') mode: string | undefined,
    @Query('hub.verify_token') token: string | undefined,
    @Query('hub.challenge') challenge: string | undefined,
    @Res() response: TextResponse,
  ): void {
    this.assertSetUp('Messenger', this.messenger.isConfigured());
    this.verifyAddress(
      this.config.messenger.verifyToken,
      mode,
      token,
      challenge,
      response,
    );
  }

  @HttpCode(200)
  @Post('whatsapp/webhook')
  async receive(
    @Req() request: WebhookRequest,
    @Headers('x-hub-signature-256') signature: string | undefined,
    @Body() body: unknown,
  ): Promise<{ received: true }> {
    this.assertSetUp('WhatsApp', this.whatsapp.isConfigured());
    this.assertSigned(request, signature, this.config.whatsapp.appSecret);
    await this.bot.handlePayload(body);
    return { received: true };
  }

  @HttpCode(200)
  @Post('messenger/webhook')
  async receiveMessenger(
    @Req() request: WebhookRequest,
    @Headers('x-hub-signature-256') signature: string | undefined,
    @Body() body: unknown,
  ): Promise<{ received: true }> {
    this.assertSetUp('Messenger', this.messenger.isConfigured());
    this.assertSigned(request, signature, this.config.messenger.appSecret);
    await this.messengerBot.handlePayload(body);
    return { received: true };
  }

  private verifyAddress(
    verifyToken: string | undefined,
    mode: string | undefined,
    token: string | undefined,
    challenge: string | undefined,
    response: TextResponse,
  ): void {
    if (mode !== 'subscribe' || !token || token !== verifyToken) {
      throw new ForbiddenException('The verify token does not match');
    }
    response
      .status(200)
      .type('text/plain')
      .send(challenge ?? '');
  }

  private assertSigned(
    request: WebhookRequest,
    signature: string | undefined,
    appSecret: string | undefined,
  ): void {
    if (!signatureMatches(request.rawBody, signature, appSecret as string)) {
      throw new UnauthorizedException('The signature does not match');
    }
  }

  private assertSetUp(platform: string, configured: boolean): void {
    if (!configured || !this.backoffice.enabled) {
      throw new NotFoundException(`The ${platform} tipline is not set up`);
    }
  }
}
