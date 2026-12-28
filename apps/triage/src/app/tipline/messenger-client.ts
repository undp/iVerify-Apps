import { Injectable, Logger } from '@nestjs/common';
import { MENU_LIMITS } from '@iverify/backoffice-db';
import { TriageConfig } from '../config';
import type { MenuRow } from './whatsapp-client';

/** What Meta says about the Facebook Page the tipline uses. */
export interface MessengerPage {
  id: string;
  /** The name people see */
  name: string;
  /** The address that opens a conversation with the Page (m.me/...) */
  entryPoint: string;
}

/** Messenger could not be reached or refused. */
export class MessengerError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'MessengerError';
  }
}

/**
 * Everything the tipline asks of Messenger. The bot only knows this; today it is answered by the Meta Graph API.
 * Without settings `isConfigured` is false and nothing else may be called.
 */
export abstract class MessengerClient {
  abstract isConfigured(): boolean;

  /** Asks Meta about the Page: succeeds only when the token works and belongs to the Page that is set. */
  abstract page(): Promise<MessengerPage>;

  /**
   * The events of the Page the Meta app is subscribed to (`messages`, ...): Meta sends a Page's messages only to apps
   * that are subscribed to the Page. Null when Meta would not say.
   */
  abstract subscribedFields(): Promise<string[] | null>;

  abstract sendText(to: string, body: string): Promise<void>;

  /** Quick replies the person taps: Messenger allows 13, with titles of up to 20 characters. */
  abstract sendMenu(
    to: string,
    body: string,
    button: string,
    rows: MenuRow[],
  ): Promise<void>;

  /** A file someone sent, from the address in the message (it needs no token). */
  abstract download(url: string): Promise<{ data: Buffer; mimeType: string }>;
}

const TIMEOUT_MS = 15_000;
/** Messenger refuses a text of more than 2000 characters and a quick reply title of more than 20 */
const TEXT_LIMIT = 2000;
const QUICK_REPLY_TITLE = 20;
const QUICK_REPLIES = 13;

const clip = (text: string, length: number): string =>
  text.length > length ? `${text.slice(0, length - 1)}…` : text;

/** The Meta Graph API for a Page, with the token and Page from the settings. */
@Injectable()
export class GraphMessengerClient extends MessengerClient {
  private readonly logger = new Logger(GraphMessengerClient.name);

  constructor(private readonly config: TriageConfig) {
    super();
  }

  private settings() {
    return this.config.messenger;
  }

  isConfigured(): boolean {
    const { pageAccessToken, pageId, verifyToken, appSecret } = this.settings();
    return !!(pageAccessToken && pageId && verifyToken && appSecret);
  }

  async page(): Promise<MessengerPage> {
    const { pageId } = this.settings();
    const body = await this.call<{
      id?: string;
      name?: string;
      username?: string;
    }>('/me?fields=id,name,username');
    if (body.id && body.id !== pageId) {
      throw new MessengerError(
        `The token belongs to the Page ${body.id}, not to the Page ${pageId} that is set`,
      );
    }
    return {
      id: body.id ?? (pageId as string),
      name: body.name ?? '',
      entryPoint: `https://m.me/${body.username || body.id || pageId}`,
    };
  }

  async subscribedFields(): Promise<string[] | null> {
    const { pageId } = this.settings();
    try {
      const body = await this.call<{
        data?: { subscribed_fields?: string[] }[];
      }>(`/${pageId}/subscribed_apps`);
      return (body.data ?? []).flatMap((app) => app.subscribed_fields ?? []);
    } catch {
      return null;
    }
  }

  async sendText(to: string, body: string): Promise<void> {
    await this.send(to, { text: clip(body, TEXT_LIMIT) });
  }

  async sendMenu(
    to: string,
    body: string,
    _button: string,
    rows: MenuRow[],
  ): Promise<void> {
    await this.send(to, {
      text: clip(body, Math.min(TEXT_LIMIT, MENU_LIMITS.body)),
      quick_replies: rows.slice(0, QUICK_REPLIES).map((row) => ({
        content_type: 'text',
        title: clip(row.title, QUICK_REPLY_TITLE),
        payload: row.id,
      })),
    });
  }

  async download(url: string): Promise<{ data: Buffer; mimeType: string }> {
    const response = await this.fetchWithTimeout(url, false);
    if (!response.ok) {
      throw new MessengerError(
        `The file could not be fetched (HTTP ${response.status})`,
        response.status,
      );
    }
    return {
      data: Buffer.from(await response.arrayBuffer()),
      mimeType:
        response.headers.get('content-type') || 'application/octet-stream',
    };
  }

  private async send(
    to: string,
    message: Record<string, unknown>,
  ): Promise<void> {
    await this.call('/me/messages', {
      recipient: { id: to },
      // An answer to what the person wrote, inside the 24 hours Messenger allows
      messaging_type: 'RESPONSE',
      message,
    });
  }

  private async call<T = unknown>(
    path: string,
    body?: Record<string, unknown>,
  ): Promise<T> {
    const { graphUrl, apiVersion } = this.settings();
    const response = await this.fetchWithTimeout(
      `${graphUrl}/${apiVersion}${path}`,
      true,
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
      this.logger.warn(`Messenger refused ${path.split('?')[0]}: ${reason}`);
      throw new MessengerError(reason, response.status);
    }
    return (await response.json()) as T;
  }

  private async fetchWithTimeout(
    url: string,
    withToken: boolean,
    init: RequestInit = {},
  ): Promise<Response> {
    const { pageAccessToken } = this.settings();
    try {
      return await fetch(url, {
        ...init,
        headers: {
          ...init.headers,
          // The address of a file is already signed by Meta and must not be sent our token
          ...(withToken ? { Authorization: `Bearer ${pageAccessToken}` } : {}),
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      throw new MessengerError(
        `Messenger could not be reached: ${(error as Error).message}`,
      );
    }
  }
}
