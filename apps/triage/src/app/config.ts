import { Injectable } from '@nestjs/common';

@Injectable()
export class TriageConfig {
  readonly enableRadioMessages: string =
    process.env.ENABLE_RADIO_MESSAGE || 'false';

  /**
   * The back office's PostgreSQL database, which triage writes intakes to directly. Connect as the restricted
   * `triage` role that the back office's migrations make (CreateTriageRole), not as the back office's own user.
   */
  readonly database = {
    host: process.env.DATABASE_HOST || undefined,
    port: Number(process.env.DATABASE_PORT) || 5432,
    user: process.env.DATABASE_USER || undefined,
    password: process.env.DATABASE_PASSWORD || undefined,
    name: process.env.DATABASE_NAME || undefined,
  };

  /** Where the bucket for files sent with a submission (and to the tiplines) is: the back office's bucket */
  readonly submissionsBucket: string =
    process.env.S3_BUCKET ||
    process.env.AWS_BUCKET_NAME ||
    'iverify-prod-cd-web';
  readonly submissionsKeyPrefix: string = process.env.S3_KEY_PREFIX ?? '';

  /**
   * The WhatsApp tipline (Meta Cloud API). Set all four of token, number, verify token and secret, or none: with none
   * there is no WhatsApp bot.
   */
  readonly whatsapp = {
    /** The permanent access token of the Meta app's system user */
    accessToken: process.env.WHATSAPP_ACCESS_TOKEN || undefined,
    /** The ID of the WhatsApp business phone number (not the phone number itself) */
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || undefined,
    /** The word Meta sends when it checks the webhook address; chosen here and typed in the Meta app */
    verifyToken: process.env.WHATSAPP_VERIFY_TOKEN || undefined,
    /** The Meta app's secret, which messages are signed with */
    appSecret: process.env.WHATSAPP_APP_SECRET || undefined,
    apiVersion: process.env.WHATSAPP_API_VERSION || 'v21.0',
    /** Only changed to try things against a stand-in (tools/mock-whatsapp.mjs) */
    graphUrl: (
      process.env.WHATSAPP_GRAPH_URL || 'https://graph.facebook.com'
    ).replace(/\/+$/, ''),
  };

  /**
   * The Messenger tipline (a Facebook Page of the same Meta app, or of another one). Set the Page access token and the
   * Page ID, with a verify token and an app secret: those two are the WhatsApp ones when the same Meta app serves both,
   * so they need not be set twice. With none there is no Messenger bot.
   */
  readonly messenger = {
    /** The access token of the Page: it sends the answers and reads the Page's details */
    pageAccessToken: process.env.MESSENGER_PAGE_ACCESS_TOKEN || undefined,
    /** The ID of the Facebook Page people write to */
    pageId: process.env.MESSENGER_PAGE_ID || undefined,
    /** The word Meta sends when it checks the webhook address (the WhatsApp one when not set apart) */
    verifyToken:
      process.env.MESSENGER_VERIFY_TOKEN ||
      process.env.WHATSAPP_VERIFY_TOKEN ||
      undefined,
    /** The secret of the Meta app the Page's messages are signed with (the WhatsApp one when not set apart) */
    appSecret:
      process.env.MESSENGER_APP_SECRET ||
      process.env.WHATSAPP_APP_SECRET ||
      undefined,
    apiVersion:
      process.env.MESSENGER_API_VERSION ||
      process.env.WHATSAPP_API_VERSION ||
      'v21.0',
    /** Only changed to try things against a stand-in (tools/mock-whatsapp.mjs answers for Messenger too) */
    graphUrl: (
      process.env.MESSENGER_GRAPH_URL ||
      process.env.WHATSAPP_GRAPH_URL ||
      'https://graph.facebook.com'
    ).replace(/\/+$/, ''),
  };

  /** The settings of the back office's database that are missing, for a clear message at start-up. */
  get missingDatabaseSettings(): string[] {
    const settings: [string, unknown][] = [
      ['DATABASE_HOST', this.database.host],
      ['DATABASE_USER', this.database.user],
      ['DATABASE_PASSWORD', this.database.password],
      ['DATABASE_NAME', this.database.name],
    ];
    return settings.filter(([, value]) => !value).map(([name]) => name);
  }
}
