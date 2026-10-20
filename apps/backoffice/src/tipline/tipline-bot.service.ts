import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppConfig } from '../config/configuration';
import { TiplineConversation } from '../database/entities/tipline.entity';
import { IntakeService } from '../intake/intake.service';
import { LanguagesService } from '../languages/languages.service';
import { ObjectStorage } from '../storage/object-storage';
import { TiplineService } from './tipline.service';
import { WhatsAppClient } from './whatsapp-client';

/** The address of a file someone sent, as it is kept with an intake (served by `GET /tipline/media/:id`). */
export const mediaAddress = (messageId: string): string =>
  `/tipline/media/${encodeURIComponent(messageId)}`;
export const mediaKey = (messageId: string): string =>
  `tipline/${messageId.replace(/[^A-Za-z0-9._=-]/g, '_')}`;

/** Files bigger than this are not kept (WhatsApp itself allows up to 100 MB for a document). */
export const MAX_MEDIA_BYTES = 16 * 1024 * 1024;

const MEDIA_KINDS = ['image', 'video', 'audio', 'document', 'sticker'] as const;
const WEB_ADDRESS = /https?:\/\/[^\s<>"']+/i;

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
 * The tipline bot. A person writes to the WhatsApp number: the bot welcomes them with the menu, takes the claim
 * they send (a text, a link, a photo, a video, a voice message) as an intake, and thanks them. While the bot is
 * paused it only says it is not taking claims. Nothing here keeps a phone number.
 */
@Injectable()
export class TiplineBotService {
  private readonly logger = new Logger(TiplineBotService.name);

  constructor(
    @InjectRepository(TiplineConversation)
    private readonly conversations: Repository<TiplineConversation>,
    private readonly tipline: TiplineService,
    private readonly intakes: IntakeService,
    private readonly languages: LanguagesService,
    private readonly storage: ObjectStorage,
    private readonly whatsapp: WhatsAppClient,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  /** What Meta sent to the webhook. One message that cannot be dealt with does not stop the others. */
  async handlePayload(payload: unknown): Promise<void> {
    const { phoneNumberId } = this.config.get('tipline', {
      infer: true,
    }).whatsapp;
    for (const message of readMessages(payload, phoneNumberId)) {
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
    const language = (await this.languages.findAll()).find(
      (candidate) => candidate.isDefault,
    )?.code;
    const texts = await this.tipline.botTexts(language);

    if (await this.tipline.isPaused()) {
      await this.whatsapp.sendText(message.from, texts['inactive']);
      return;
    }

    const userKey = createHash('sha256').update(message.from).digest('hex');
    const state =
      (await this.conversations.findOne({ where: { userKey } }))?.state ??
      'idle';
    const menu = await this.tipline.botMenu(language);

    if (message.menuOptionId) {
      const option = menu.find((item) => item.id === message.menuOptionId);
      if (option?.kind === 'submit_claim') {
        await this.setState(userKey, 'awaiting_claim');
        await this.whatsapp.sendText(message.from, texts['claim_prompt']);
      } else if (option) {
        await this.setState(userKey, 'idle');
        await this.whatsapp.sendText(message.from, option.reply);
      } else {
        await this.showMenu(message.from, texts, menu, userKey);
      }
      return;
    }

    const looksLikeAClaim = !!message.media || WEB_ADDRESS.test(message.text);
    if (state === 'awaiting_claim' || looksLikeAClaim) {
      await this.takeClaim(message, userKey, texts);
      return;
    }
    await this.showMenu(message.from, texts, menu, userKey);
  }

  private async showMenu(
    to: string,
    texts: Record<string, string>,
    menu: { id: string; label: string }[],
    userKey: string,
  ): Promise<void> {
    await this.whatsapp.sendText(to, texts['welcome']);
    if (menu.length) {
      await this.whatsapp.sendMenu(
        to,
        texts['menu_prompt'],
        texts['menu_button'],
        menu.map((item) => ({ id: item.id, title: item.label })),
      );
      await this.setState(userKey, 'idle');
    } else {
      // No menu to choose from: the next thing they send is the claim
      await this.whatsapp.sendText(to, texts['claim_prompt']);
      await this.setState(userKey, 'awaiting_claim');
    }
  }

  private async takeClaim(
    message: IncomingMessage,
    userKey: string,
    texts: Record<string, string>,
  ): Promise<void> {
    const attachment = message.media ? await this.keepMedia(message) : null;
    let content = message.text.trim();
    if (message.media && !attachment && !content) {
      // The file could not be kept; still record that a claim came in
      content = `[${message.media.kind} received, but it could not be saved]`;
    }
    const url = WEB_ADDRESS.exec(content)?.[0] ?? null;

    const { created } = await this.intakes.receive({
      channel: 'whatsapp',
      externalReference: message.id,
      content,
      url,
      attachmentUrls: attachment ? [attachment] : [],
      receivedAt: message.receivedAt,
    });
    await this.setState(userKey, 'idle');
    // Meta sends a message again when it is not answered in time; thank the person only once
    if (created) {
      await this.whatsapp.sendText(message.from, texts['acknowledgement']);
    }
  }

  /** Keeps a file the person sent in storage; resolves to its address, or null when it could not be kept. */
  private async keepMedia(message: IncomingMessage): Promise<string | null> {
    if (!message.media || !this.storage.isConfigured()) return null;
    try {
      const file = await this.whatsapp.downloadMedia(message.media.id);
      if (file.data.length > MAX_MEDIA_BYTES) return null;
      await this.storage.put(mediaKey(message.id), file.data, file.mimeType);
      return mediaAddress(message.id);
    } catch (error) {
      this.logger.warn(
        `A file sent to the tipline (${message.id}) was not kept: ${(error as Error).message}`,
      );
      return null;
    }
  }

  private async setState(userKey: string, state: string): Promise<void> {
    await this.conversations.save({ userKey, state });
  }
}
