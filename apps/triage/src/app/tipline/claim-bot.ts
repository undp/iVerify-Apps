import { createHash } from 'node:crypto';
import type { BotMenuItem } from '@iverify/backoffice-db';
import { BackofficeStores } from '../backoffice/backoffice-stores';

export const WEB_ADDRESS = /https?:\/\/[^\s<>"']+/i;

/** The channels with a bot that takes claims. */
export type BotChannelName = 'whatsapp' | 'messenger';

/** What the bot says to a person, on whichever platform they wrote on. */
export interface BotChannel {
  sendText(to: string, body: string): Promise<void>;
  /** The menu to pick an option from; `button` is the label of the list where a platform has one */
  sendMenu(
    to: string,
    body: string,
    button: string,
    rows: { id: string; title: string }[],
  ): Promise<void>;
}

/** A file that was kept: where, and the fingerprint of its content (which lets the back office see the same file sent again). */
export interface KeptFile {
  address: string;
  fingerprint: string;
}

/** One file that came with a message: what kind it is, and how to keep it. */
export interface BotFile {
  kind: string;
  /** Resolves to where the file is kept, or null when it could not be kept */
  keep: () => Promise<KeptFile | null>;
}

/** One message from a person, read out of what the platform sent, the same for every platform. */
export interface BotMessage {
  /** The platform's id of the message; a message sent again by the platform has the same one */
  id: string;
  /** Who to answer: the platform's id of the person; used to answer and never stored */
  from: string;
  receivedAt: Date;
  /** What the person typed, or the caption of a file */
  text: string;
  /** The option picked from the menu, when that is what this is */
  menuOptionId: string | null;
  files: BotFile[];
}

/**
 * The conversation of a tipline bot, the same on every platform. A person writes: the bot welcomes them with the menu,
 * takes the claim they send (a text, a link, a photo, a video, a voice message) as an intake in the back office, and
 * thanks them. While the channel is switched off in the back office it only says it is not taking claims. The menu and
 * the messages are the ones admins set in the back office. Nothing here keeps who the person is: they are known by a
 * hash of the platform's id.
 */
export class ClaimBot {
  constructor(
    private readonly backoffice: BackofficeStores,
    private readonly channel: BotChannelName,
    private readonly platform: BotChannel,
  ) {}

  async handle(message: BotMessage): Promise<void> {
    const store = this.backoffice.tipline;
    const language = await store.defaultLanguage();
    const texts = await store.botTexts(language);

    if (!(await store.channelEnabled(this.channel))) {
      await this.platform.sendText(message.from, texts['inactive']);
      return;
    }

    const userKey = this.userKey(message.from);
    const state = await store.conversationState(userKey);
    const menu = await store.botMenu(language);

    if (message.menuOptionId) {
      const option = menu.find((item) => item.id === message.menuOptionId);
      if (option?.kind === 'submit_claim') {
        await store.setConversationState(userKey, 'awaiting_claim');
        await this.platform.sendText(message.from, texts['claim_prompt']);
      } else if (option) {
        await store.setConversationState(userKey, 'idle');
        await this.platform.sendText(message.from, option.reply);
      } else {
        await this.showMenu(message.from, texts, menu, userKey);
      }
      return;
    }

    const looksLikeAClaim =
      message.files.length > 0 || WEB_ADDRESS.test(message.text);
    if (state === 'awaiting_claim' || looksLikeAClaim) {
      await this.takeClaim(message, userKey, texts);
      return;
    }
    await this.showMenu(message.from, texts, menu, userKey);
  }

  /** WhatsApp keeps its people under the hash of their number, as it always has; the others are told apart by a prefix. */
  private userKey(from: string): string {
    const key = this.channel === 'whatsapp' ? from : `${this.channel}:${from}`;
    return createHash('sha256').update(key).digest('hex');
  }

  private async showMenu(
    to: string,
    texts: Record<string, string>,
    menu: BotMenuItem[],
    userKey: string,
  ): Promise<void> {
    const store = this.backoffice.tipline;
    await this.platform.sendText(to, texts['welcome']);
    if (menu.length) {
      await this.platform.sendMenu(
        to,
        texts['menu_prompt'],
        texts['menu_button'],
        menu.map((item) => ({ id: item.id, title: item.label })),
      );
      await store.setConversationState(userKey, 'idle');
    } else {
      // No menu to choose from: the next thing they send is the claim
      await this.platform.sendText(to, texts['claim_prompt']);
      await store.setConversationState(userKey, 'awaiting_claim');
    }
  }

  private async takeClaim(
    message: BotMessage,
    userKey: string,
    texts: Record<string, string>,
  ): Promise<void> {
    const kept = (
      await Promise.all(message.files.map((file) => file.keep()))
    ).filter((file): file is KeptFile => !!file);
    const attachments = kept.map((file) => file.address);
    let content = message.text.trim();
    if (message.files.length && !attachments.length && !content) {
      // The files could not be kept; still record that a claim came in
      const kinds = [...new Set(message.files.map((file) => file.kind))];
      content = `[${kinds.join(', ')} received, but it could not be saved]`;
    }
    const url = WEB_ADDRESS.exec(content)?.[0] ?? null;

    const { created } = await this.backoffice.intakes.receive({
      channel: this.channel,
      externalReference: message.id,
      content,
      url,
      attachmentUrls: attachments,
      attachmentHashes: kept.map((file) => file.fingerprint),
      receivedAt: message.receivedAt,
    });
    await this.backoffice.tipline.setConversationState(userKey, 'idle');
    // The platform sends a message again when it is not answered in time; thank the person only once
    if (created) {
      await this.platform.sendText(message.from, texts['acknowledgement']);
    }
  }
}
