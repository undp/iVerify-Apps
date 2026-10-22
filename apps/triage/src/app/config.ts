import { Injectable } from '@nestjs/common';

@Injectable()
export class TriageConfig {
  readonly enableRadioMessages: string =
    process.env.ENABLE_RADIO_MESSAGE || 'false';
  readonly originalPostTimeField: string =
    process.env.ORIGINAL_POST_TIME_FIELD || 'Original Reported Date';
  readonly checkRadioTag: string = process.env.CHECK_RADIO_TAG;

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
   * there is no WhatsApp bot. It needs the back office as the intake target.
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
   * Where submissions go: the back office's database, or Meedan Check for a country that has not cut over yet.
   * INTAKE_TARGET says so; without it the back office is used when DATABASE_HOST is set, and Meedan Check otherwise.
   */
  get intakeTarget(): 'backoffice' | 'meedan' {
    const asked = process.env.INTAKE_TARGET?.trim().toLowerCase();
    if (asked === 'backoffice' || asked === 'meedan') return asked;
    return this.database.host ? 'backoffice' : 'meedan';
  }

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
