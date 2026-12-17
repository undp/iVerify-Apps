import { Injectable, Logger } from '@nestjs/common';
import {
  fileFingerprint,
  MAX_MEDIA_BYTES,
  mediaAddress,
} from '@iverify/backoffice-db';
import { BackofficeStores } from '../backoffice/backoffice-stores';
import { TriageConfig } from '../config';
import { ClaimBot, KeptFile } from './claim-bot';
import { TiplineMedia } from './tipline-media';
import { WhatsAppClient } from './whatsapp-client';

const MEDIA_KINDS = ['image', 'video', 'audio', 'document', 'sticker'] as const;

/** One message from a person, read out of what Meta sent. */
export interface IncomingMessage {
  id: string;
  /** The sender's WhatsApp number; used to answer and never stored */
  from: string;
  receivedAt: Date;
  /** What the person typed, or the caption of a file */
  text: string;
  /** The option picked from the menu, when that is what this is */
  menuOptionId: string | null;
  media: { id: string; kind: string; mimeType: string } | null;
}

interface WebhookPayload {
  entry?: {
    changes?: {
      value?: {
        metadata?: { phone_number_id?: string };
        messages?: Record<string, unknown>[];
      };
    }[];
  }[];
}

/** The messages in a webhook call for the tipline's number; delivery receipts and other numbers are left out. */
export function readMessages(
  payload: unknown,
  phoneNumberId: string | undefined,
): IncomingMessage[] {
  const result: IncomingMessage[] = [];
  for (const entry of (payload as WebhookPayload)?.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value;
      if (!value?.messages) continue;
      if (phoneNumberId && value.metadata?.phone_number_id !== phoneNumberId) {
        continue;
      }
      for (const raw of value.messages) {
        const id = String(raw['id'] ?? '');
        const from = String(raw['from'] ?? '');
        if (!id || !from) continue;
        const seconds = Number(raw['timestamp']);
        const type = String(raw['type'] ?? '');
        let text = '';
        let menuOptionId: string | null = null;
        let media: IncomingMessage['media'] = null;
        if (type === 'text') {
          text = String((raw['text'] as { body?: string })?.body ?? '');
        } else if (type === 'interactive') {
          const reply = (
            raw['interactive'] as Record<string, { id?: string }>
          )?.['list_reply'];
          menuOptionId = reply?.id ?? null;
        } else if ((MEDIA_KINDS as readonly string[]).includes(type)) {
          const file = raw[type] as {
            id?: string;
            mime_type?: string;
            caption?: string;
          };
          text = file?.caption ?? '';
          if (file?.id) {
            media = {
              id: file.id,
              kind: type,
              mimeType: file.mime_type ?? 'application/octet-stream',
            };
          }
        }
        result.push({
          id,
          from,
          receivedAt:
            Number.isFinite(seconds) && seconds > 0
              ? new Date(seconds * 1000)
              : new Date(),
          text,
          menuOptionId,
          media,
        });
      }
    }
  }
  return result;
}

/**
 * The WhatsApp tipline bot: reads what Meta sent to the webhook and lets the shared conversation (`ClaimBot`) answer.
 * A file a person sent is fetched from WhatsApp and kept in the bucket when the claim is taken.
 */
@Injectable()
export class TiplineBotService {
  private readonly logger = new Logger(TiplineBotService.name);
  private readonly bot: ClaimBot;

  constructor(
    backoffice: BackofficeStores,
    private readonly media: TiplineMedia,
    private readonly whatsapp: WhatsAppClient,
    private readonly config: TriageConfig,
  ) {
    this.bot = new ClaimBot(backoffice, 'whatsapp', whatsapp);
  }

  /** What Meta sent to the webhook. One message that cannot be dealt with does not stop the others. */
  async handlePayload(payload: unknown): Promise<void> {
    for (const message of readMessages(
      payload,
      this.config.whatsapp.phoneNumberId,
    )) {
      try {
        await this.handle(message);
      } catch (error) {
        this.logger.error(
          `A tipline message (${message.id}) could not be dealt with: ${(error as Error).message}`,
        );
      }
    }
  }

  async handle(message: IncomingMessage): Promise<void> {
    await this.bot.handle({
      id: message.id,
      from: message.from,
      receivedAt: message.receivedAt,
      text: message.text,
      menuOptionId: message.menuOptionId,
      files: message.media
        ? [{ kind: message.media.kind, keep: () => this.keepMedia(message) }]
        : [],
    });
  }

  /** Keeps a file the person sent in the bucket; resolves to where it is, or null when it could not be kept. */
  private async keepMedia(message: IncomingMessage): Promise<KeptFile | null> {
    if (!message.media || !this.media.isConfigured()) return null;
    try {
      const file = await this.whatsapp.downloadMedia(message.media.id);
      if (file.data.length > MAX_MEDIA_BYTES) return null;
      await this.media.put(message.id, file.data, file.mimeType);
      return {
        address: mediaAddress(message.id, message.media.kind),
        fingerprint: fileFingerprint(file.data),
      };
    } catch (error) {
      this.logger.warn(
        `A file sent to the tipline (${message.id}) was not kept: ${(error as Error).message}`,
      );
      return null;
    }
  }
}
