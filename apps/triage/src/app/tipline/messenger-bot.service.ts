import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import {
  fileFingerprint,
  MAX_MEDIA_BYTES,
  mediaAddress,
} from '@iverify/backoffice-db';
import { BackofficeStores } from '../backoffice/backoffice-stores';
import { TriageConfig } from '../config';
import { ClaimBot, KeptFile } from './claim-bot';
import { MessengerClient } from './messenger-client';
import { TiplineMedia } from './tipline-media';

/** A file that came with a Messenger message: its kind, and the address Meta serves it from for a while. */
export interface MessengerAttachment {
  kind: string;
  url: string;
}

/** One message from a person to the Page, read out of what Meta sent. */
export interface MessengerMessage {
  /** The message's id (`mid`); a message Meta sends again has the same one */
  id: string;
  /** The person's id for this Page (a page-scoped id): used to answer and never stored */
  from: string;
  receivedAt: Date;
  /** What the person typed, with the address of a link they shared */
  text: string;
  /** The option tapped on the menu, when that is what this is */
  menuOptionId: string | null;
  attachments: MessengerAttachment[];
}

interface MessagingEvent {
  sender?: { id?: string };
  recipient?: { id?: string };
  timestamp?: number;
  message?: {
    mid?: string;
    text?: string;
    is_echo?: boolean;
    quick_reply?: { payload?: string };
    attachments?: { type?: string; payload?: { url?: string } }[];
  };
  postback?: { mid?: string; payload?: string };
}

interface PagePayload {
  object?: string;
  entry?: { messaging?: MessagingEvent[] }[];
}

/** What Messenger calls the kinds of file; the tipline keeps them under the kinds WhatsApp uses. */
const KINDS: Record<string, string> = {
  image: 'image',
  video: 'video',
  audio: 'audio',
  file: 'document',
};

/**
 * The messages in a webhook call for the tipline's Page. What the Page itself sent (the "echo" of its own answers),
 * delivery and read receipts, and other Pages are left out. Tapping Get Started or a button on the Page, which Meta
 * sends as a postback, counts as a message with nothing in it, so the bot welcomes the person.
 */
export function readMessengerMessages(
  payload: unknown,
  pageId: string | undefined,
): MessengerMessage[] {
  const result: MessengerMessage[] = [];
  const body = payload as PagePayload;
  if (body?.object !== 'page') return result;
  for (const entry of body.entry ?? []) {
    for (const event of entry.messaging ?? []) {
      const from = event.sender?.id;
      if (!from || event.message?.is_echo) continue;
      if (pageId && event.recipient?.id !== pageId) continue;
      if (!event.message && !event.postback) continue;

      const received = event.timestamp ? new Date(event.timestamp) : new Date();
      const id =
        event.message?.mid ??
        event.postback?.mid ??
        `${from}.${event.timestamp ?? received.getTime()}`;
      let text = event.message?.text ?? '';
      const attachments: MessengerAttachment[] = [];
      for (const attachment of event.message?.attachments ?? []) {
        const url = attachment.payload?.url;
        const kind = KINDS[attachment.type ?? ''];
        if (kind && url) attachments.push({ kind, url });
        // A link shared from somewhere else comes as a "fallback" with its address
        else if (attachment.type === 'fallback' && url) {
          text = text ? `${text} ${url}` : url;
        }
      }
      result.push({
        id,
        from,
        receivedAt: Number.isNaN(received.getTime()) ? new Date() : received,
        text,
        menuOptionId: event.message?.quick_reply?.payload ?? null,
        attachments,
      });
    }
  }
  return result;
}

/**
 * The Messenger tipline bot: reads what Meta sent to the webhook and lets the shared conversation (`ClaimBot`) answer,
 * as the WhatsApp one does. The files are fetched from the addresses in the message and kept in the bucket when the
 * claim is taken.
 */
@Injectable()
export class MessengerBotService {
  private readonly logger = new Logger(MessengerBotService.name);
  private readonly bot: ClaimBot;

  constructor(
    backoffice: BackofficeStores,
    private readonly media: TiplineMedia,
    private readonly messenger: MessengerClient,
    private readonly config: TriageConfig,
  ) {
    this.bot = new ClaimBot(backoffice, 'messenger', messenger);
  }

  /** What Meta sent to the webhook. One message that cannot be dealt with does not stop the others. */
  async handlePayload(payload: unknown): Promise<void> {
    for (const message of readMessengerMessages(
      payload,
      this.config.messenger.pageId,
    )) {
      try {
        await this.handle(message);
      } catch (error) {
        this.logger.error(
          `A Messenger message (${message.id}) could not be dealt with: ${(error as Error).message}`,
        );
      }
    }
  }

  async handle(message: MessengerMessage): Promise<void> {
    await this.bot.handle({
      id: message.id,
      from: message.from,
      receivedAt: message.receivedAt,
      text: message.text,
      menuOptionId: message.menuOptionId,
      files: message.attachments.map((attachment, index) => ({
        kind: attachment.kind,
        keep: () => this.keepFile(message, attachment, index),
      })),
    });
  }

  /**
   * Keeps a file the person sent in the bucket; resolves to where it is, or null when it could not be kept. A message
   * id is long and has characters a file name should not, so the file is named from a hash of it.
   */
  private async keepFile(
    message: MessengerMessage,
    attachment: MessengerAttachment,
    index: number,
  ): Promise<KeptFile | null> {
    if (!this.media.isConfigured()) return null;
    const name = `messenger.${createHash('sha256').update(message.id).digest('hex').slice(0, 32)}.${index}`;
    try {
      const file = await this.messenger.download(attachment.url);
      if (file.data.length > MAX_MEDIA_BYTES) return null;
      await this.media.put(name, file.data, file.mimeType);
      return {
        address: mediaAddress(name, attachment.kind),
        fingerprint: fileFingerprint(file.data),
      };
    } catch (error) {
      this.logger.warn(
        `A file sent to Messenger (${message.id}) was not kept: ${(error as Error).message}`,
      );
      return null;
    }
  }
}
