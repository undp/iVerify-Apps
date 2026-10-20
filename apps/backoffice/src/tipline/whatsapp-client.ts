import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppConfig } from '../config/configuration';

/** What Meta says about the business number the tipline uses. */
export interface WhatsAppAccount {
  /** The number as people know it, such as +232 30 968 702 */
  displayPhoneNumber: string;
  /** The name of the business shown to people */
  verifiedName: string;
}

export interface MenuRow {
  id: string;
  title: string;
}

/** WhatsApp could not be reached or refused. */
export class WhatsAppError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'WhatsAppError';
  }
}

/**
 * Everything the tipline asks of WhatsApp. The bot only knows this; today it is answered by the Meta Cloud API.
 * Without settings `isConfigured` is false and nothing else may be called.
 */
export abstract class WhatsAppClient {
  abstract isConfigured(): boolean;

  /** Asks Meta about the number: succeeds only when the token and the number work. */
  abstract account(): Promise<WhatsAppAccount>;

  abstract sendText(to: string, body: string): Promise<void>;

  /** A list of options the person picks from; WhatsApp allows ten rows, with titles of up to 24 characters. */
  abstract sendMenu(
    to: string,
    body: string,
    button: string,
    rows: MenuRow[],
  ): Promise<void>;

  /** A file someone sent, by the id in the message. */
  abstract downloadMedia(
    mediaId: string,
  ): Promise<{ data: Buffer; mimeType: string }>;
}

const TIMEOUT_MS = 15_000;
/** WhatsApp's own limits on a list message */
export const MENU_LIMITS = { rows: 10, title: 24, button: 20, body: 1024 };

const clip = (text: string, length: number): string =>
  text.length > length ? `${text.slice(0, length - 1)}…` : text;

/** The Meta Cloud API (Graph API), with the token and number from the settings. */
@Injectable()
export class GraphWhatsAppClient extends WhatsAppClient {
  private readonly logger = new Logger(GraphWhatsAppClient.name);

  constructor(private readonly config: ConfigService<AppConfig, true>) {
    super();
  }

  private settings() {
    return this.config.get('tipline', { infer: true }).whatsapp;
  }

  isConfigured(): boolean {
    const { accessToken, phoneNumberId, verifyToken, appSecret } =
      this.settings();
    return !!(accessToken && phoneNumberId && verifyToken && appSecret);
  }

  async account(): Promise<WhatsAppAccount> {
    const { phoneNumberId } = this.settings();
    const body = await this.call<{
      display_phone_number?: string;
      verified_name?: string;
    }>(`/${phoneNumberId}?fields=display_phone_number,verified_name`);
    return {
      displayPhoneNumber: body.display_phone_number ?? '',
      verifiedName: body.verified_name ?? '',
    };
  }

  async sendText(to: string, body: string): Promise<void> {
    await this.send({
      to,
      type: 'text',
      text: { body: clip(body, 4096), preview_url: false },
    });
  }

  async sendMenu(
    to: string,
    body: string,
    button: string,
    rows: MenuRow[],
  ): Promise<void> {
    await this.send({
      to,
      type: 'interactive',
      interactive: {
        type: 'list',
        body: { text: clip(body, MENU_LIMITS.body) },
        action: {
          button: clip(button, MENU_LIMITS.button),
          sections: [
            {
              rows: rows.slice(0, MENU_LIMITS.rows).map((row) => ({
                id: row.id,
                title: clip(row.title, MENU_LIMITS.title),
              })),
            },
          ],
        },
      },
    });
  }

  async downloadMedia(
    mediaId: string,
  ): Promise<{ data: Buffer; mimeType: string }> {
    const info = await this.call<{ url?: string; mime_type?: string }>(
      `/${encodeURIComponent(mediaId)}`,
    );
    if (!info.url) throw new WhatsAppError('WhatsApp gave no address for it');
    const response = await this.fetchWithTimeout(info.url);
    if (!response.ok) {
      throw new WhatsAppError(
        `The file could not be fetched (HTTP ${response.status})`,
        response.status,
      );
    }
    return {
      data: Buffer.from(await response.arrayBuffer()),
      mimeType:
        info.mime_type ||
        response.headers.get('content-type') ||
        'application/octet-stream',
    };
  }

  private async send(message: Record<string, unknown>): Promise<void> {
    const { phoneNumberId } = this.settings();
    await this.call(`/${phoneNumberId}/messages`, {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      ...message,
    });
  }

  private async call<T = unknown>(
    path: string,
    body?: Record<string, unknown>,
  ): Promise<T> {
    const { graphUrl, apiVersion } = this.settings();
    const response = await this.fetchWithTimeout(
      `${graphUrl}/${apiVersion}${path}`,
      body
        ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }
        : {},
    );
    if (!response.ok) {
      let reason = `HTTP ${response.status}`;
      try {
        const error = (await response.json()) as {
          error?: { message?: string };
        };
        if (error.error?.message) reason = error.error.message;
      } catch {
        // not JSON: keep the status
      }
      this.logger.warn(`WhatsApp refused ${path.split('?')[0]}: ${reason}`);
      throw new WhatsAppError(reason, response.status);
    }
    return (await response.json()) as T;
  }

  private async fetchWithTimeout(
    url: string,
    init: RequestInit = {},
  ): Promise<Response> {
    const { accessToken } = this.settings();
    try {
      return await fetch(url, {
        ...init,
        headers: {
          ...init.headers,
          Authorization: `Bearer ${accessToken}`,
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      throw new WhatsAppError(
        `WhatsApp could not be reached: ${(error as Error).message}`,
      );
    }
  }
}
