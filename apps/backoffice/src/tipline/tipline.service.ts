import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { Caller } from '../common/caller';
import { planReorder } from '../common/ordered-list';
import {
  MENU_ITEM_KINDS,
  MENU_LIMITS,
  MenuItemKind,
  TIPLINE_SETTINGS_ID,
  TIPLINE_TEXTS,
  TiplineChannel,
  TiplineChannelStatus,
  TiplineMenuItem,
  TiplineMessage,
  TiplineSettings,
} from '@iverify/backoffice-db';
import {
  diffTexts,
  LanguageTexts,
  TextChange,
  TranslationsService,
} from '../translations/translations.service';

const MENU_ENTITY = TIPLINE_TEXTS.menuItem;
const MESSAGE_ENTITY = TIPLINE_TEXTS.message;

/** The longest text of each part, and how many options the menu can have (the limits of a WhatsApp list). */
export const TIPLINE_LIMITS = {
  menuItems: MENU_LIMITS.rows,
  label: MENU_LIMITS.title,
  reply: 1000,
  /** Per message: the button label is much shorter than the others */
  message: { menu_button: MENU_LIMITS.button, menu_prompt: MENU_LIMITS.body },
  defaultMessage: 1000,
};

/** What triage last found out about a channel's account, and when; never checked yet when `checkedAt` is null. */
export interface TiplinePlatform extends TiplineChannelStatus {
  checkedAt: Date | null;
}

const NEVER_CHECKED: TiplineChannelStatus = {
  configured: false,
  online: false,
  displayPhoneNumber: null,
  verifiedName: null,
  entryPoint: null,
  error: null,
};

const ENABLED_FIELD = {
  whatsapp: 'whatsappEnabled',
  messenger: 'messengerEnabled',
} as const satisfies Record<TiplineChannel, keyof TiplineSettings>;

export interface MenuItemTexts {
  languageCode: string;
  label?: string | null;
  reply?: string | null;
}

export interface MenuItemView {
  item: TiplineMenuItem;
  label: string;
  reply: string;
  translations: LanguageTexts[];
}

export interface MessageTexts {
  languageCode: string;
  text?: string | null;
}

export interface MessageView {
  message: TiplineMessage;
  text: string;
  translations: LanguageTexts[];
}

const menuChanges = (texts: MenuItemTexts[]): TextChange[] =>
  texts.map(({ languageCode, label, reply }) => ({
    languageCode,
    fields: { label, reply },
  }));

/**
 * What admins set for the tipline in Configurations: which channels are switched on, the menu the bots offer and the
 * messages they send. The bots themselves run in the triage service, which has the platform settings (token, number)
 * and reads all of this from the database; it records whether the number answers, which is reported here.
 */
@Injectable()
export class TiplineService {
  constructor(
    @InjectRepository(TiplineSettings)
    private readonly settings: Repository<TiplineSettings>,
    @InjectRepository(TiplineMenuItem)
    private readonly menu: Repository<TiplineMenuItem>,
    @InjectRepository(TiplineMessage)
    private readonly messages: Repository<TiplineMessage>,
    private readonly translations: TranslationsService,
    private readonly audit: AuditService,
  ) {}

  async getSettings(): Promise<TiplineSettings> {
    const found = await this.settings.findOne({
      where: { id: TIPLINE_SETTINGS_ID },
    });
    return (
      found ??
      this.settings.save(
        this.settings.create({
          id: TIPLINE_SETTINGS_ID,
          whatsappEnabled: true,
          messengerEnabled: false,
        }),
      )
    );
  }

  /** Switches a channel's bot on or off. While off, the bot only says it is not taking claims, and takes none. */
  async setChannelEnabled(
    channel: TiplineChannel,
    enabled: boolean,
    by: Caller,
  ): Promise<TiplineSettings> {
    const field = ENABLED_FIELD[channel];
    if (!field) throw new BadRequestException('Unknown tipline channel');
    const current = await this.getSettings();
    if (current[field] === enabled) return current;
    await this.settings.manager.transaction(async (manager) => {
      await manager.update(
        TiplineSettings,
        { id: TIPLINE_SETTINGS_ID },
        { [field]: enabled },
      );
      await this.audit.record(
        {
          by,
          action: enabled
            ? 'tipline.channel_enabled'
            : 'tipline.channel_disabled',
          entityType: 'tipline',
          entityId: String(TIPLINE_SETTINGS_ID),
          changes: { channel, enabled: [!enabled, enabled] },
        },
        manager,
      );
    });
    return this.getSettings();
  }

  /** Whether WhatsApp is set up and answers, as the triage service last found it. */
  async whatsappPlatform(): Promise<TiplinePlatform> {
    const settings = await this.getSettings();
    return {
      ...NEVER_CHECKED,
      ...(settings.whatsappStatus ?? {}),
      checkedAt: settings.whatsappCheckedAt ?? null,
    };
  }

  /** The same for the Messenger Page. */
  async messengerPlatform(): Promise<TiplinePlatform> {
    const settings = await this.getSettings();
    return {
      ...NEVER_CHECKED,
      ...(settings.messengerStatus ?? {}),
      checkedAt: settings.messengerCheckedAt ?? null,
    };
  }

  // ---- the menu

  async listMenu(languageCode?: string): Promise<MenuItemView[]> {
    const items = await this.menu.find({ order: { position: 'ASC' } });
    return this.menuViews(items, languageCode);
  }

  async createMenuItem(
    kind: MenuItemKind,
    translations: MenuItemTexts[],
    by: Caller,
  ): Promise<MenuItemView> {
    if (!MENU_ITEM_KINDS.includes(kind)) {
      throw new BadRequestException('Unknown kind of menu option');
    }
    this.assertReplyGiven(kind, translations);
    const id = await this.menu.manager.transaction(async (manager) => {
      const count = await manager.count(TiplineMenuItem);
      if (count >= TIPLINE_LIMITS.menuItems) {
        throw new BadRequestException(
          `The menu can have at most ${TIPLINE_LIMITS.menuItems} options`,
        );
      }
      const last = await manager.maximum(TiplineMenuItem, 'position');
      const item = await manager.save(
        manager.create(TiplineMenuItem, { kind, position: (last ?? 0) + 1 }),
      );
      await this.translations.apply(
        MENU_ENTITY,
        item.id,
        menuChanges(translations),
        this.menuRules(kind),
        manager,
      );
      await this.audit.record(
        {
          by,
          action: 'tipline.menu_item_created',
          entityType: MENU_ENTITY,
          entityId: item.id,
          changes: {
            kind,
            texts: diffTexts({}, menuChanges(translations)).diff,
          },
        },
        manager,
      );
      return item.id;
    });
    return (await this.menuViews([await this.getMenuItem(id)]))[0];
  }

  async updateMenuItem(
    id: string,
    translations: MenuItemTexts[],
    by: Caller,
  ): Promise<MenuItemView> {
    const item = await this.getMenuItem(id);
    const kind = item.kind as MenuItemKind;
    const before = await this.translations.ownTexts(MENU_ENTITY, id);
    const texts = diffTexts(before, menuChanges(translations));
    if (texts.changes.length) {
      await this.menu.manager.transaction(async (manager) => {
        await this.translations.apply(
          MENU_ENTITY,
          id,
          texts.changes,
          this.menuRules(kind),
          manager,
        );
        await this.audit.record(
          {
            by,
            action: 'tipline.menu_item_updated',
            entityType: MENU_ENTITY,
            entityId: id,
            changes: { kind, texts: texts.diff },
          },
          manager,
        );
      });
    }
    return (await this.menuViews([item]))[0];
  }

  async reorderMenu(ids: string[], by: Caller): Promise<MenuItemView[]> {
    const current = await this.menu.find({ order: { position: 'ASC' } });
    const plan = planReorder(
      current.map((item) => item.id),
      ids,
    );
    if (plan) {
      await this.menu.manager.transaction(async (manager) => {
        for (const { id, position } of plan) {
          await manager.update(TiplineMenuItem, { id }, { position });
        }
        await this.audit.record(
          {
            by,
            action: 'tipline.menu_reordered',
            entityType: MENU_ENTITY,
            entityId: 'list',
            changes: { order: ids },
          },
          manager,
        );
      });
    }
    return this.listMenu();
  }

  async removeMenuItem(id: string, by: Caller): Promise<boolean> {
    const item = await this.getMenuItem(id);
    const own = await this.translations.ownTexts(MENU_ENTITY, id);
    await this.menu.manager.transaction(async (manager) => {
      await this.translations.removeAll(MENU_ENTITY, id, manager);
      await manager.delete(TiplineMenuItem, { id });
      // Close the gap in the numbering
      await manager.query(
        `UPDATE "tipline_menu_items" m SET "position" = r.n
         FROM (SELECT "id", row_number() OVER (ORDER BY "position", "createdAt") AS n FROM "tipline_menu_items") r
         WHERE m."id" = r."id" AND m."position" <> r.n`,
      );
      await this.audit.record(
        {
          by,
          action: 'tipline.menu_item_deleted',
          entityType: MENU_ENTITY,
          entityId: id,
          changes: { kind: item.kind, label: own['en']?.['label'] ?? null },
        },
        manager,
      );
    });
    return true;
  }

  // ---- the messages

  async listMessages(languageCode?: string): Promise<MessageView[]> {
    const messages = await this.messages.find({ order: { key: 'ASC' } });
    return this.messageViews(messages, languageCode);
  }

  async updateMessage(
    id: string,
    translations: MessageTexts[],
    by: Caller,
  ): Promise<MessageView> {
    const message = await this.messages.findOne({ where: { id } });
    if (!message) throw new NotFoundException('Message not found');
    const changes: TextChange[] = translations.map(
      ({ languageCode, text }) => ({ languageCode, fields: { text } }),
    );
    const before = await this.translations.ownTexts(MESSAGE_ENTITY, id);
    const texts = diffTexts(before, changes);
    if (texts.changes.length) {
      await this.messages.manager.transaction(async (manager) => {
        await this.translations.apply(
          MESSAGE_ENTITY,
          id,
          texts.changes,
          {
            requiredInEnglish: ['text'],
            maxLength: { text: this.messageLimit(message.key) },
          },
          manager,
        );
        await this.audit.record(
          {
            by,
            action: 'tipline.message_updated',
            entityType: MESSAGE_ENTITY,
            entityId: id,
            changes: { key: message.key, texts: texts.diff },
          },
          manager,
        );
      });
    }
    return (await this.messageViews([message]))[0];
  }

  private messageLimit(key: string): number {
    const limits = TIPLINE_LIMITS.message as Record<string, number>;
    return limits[key] ?? TIPLINE_LIMITS.defaultMessage;
  }

  private menuRules(kind: MenuItemKind) {
    return {
      requiredInEnglish: kind === 'reply' ? ['label', 'reply'] : ['label'],
      maxLength: { label: TIPLINE_LIMITS.label, reply: TIPLINE_LIMITS.reply },
    };
  }

  private assertReplyGiven(kind: MenuItemKind, texts: MenuItemTexts[]): void {
    const english = texts.find((text) => text.languageCode === 'en');
    if (kind === 'reply' && !english?.reply?.trim()) {
      throw new BadRequestException(
        'An option that answers with a text needs that text in English',
      );
    }
  }

  private async getMenuItem(id: string): Promise<TiplineMenuItem> {
    const item = await this.menu.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Menu option not found');
    return item;
  }

  private async menuViews(
    items: TiplineMenuItem[],
    languageCode?: string,
  ): Promise<MenuItemView[]> {
    const ids = items.map((item) => item.id);
    const [resolved, perLanguage] = await Promise.all([
      this.translations.resolve(MENU_ENTITY, ids, languageCode),
      this.translations.forAdmin(MENU_ENTITY, ids, ['label', 'reply']),
    ]);
    return items.map((item) => ({
      item,
      label: resolved.get(item.id)?.label ?? '',
      reply: resolved.get(item.id)?.reply ?? '',
      translations: perLanguage.get(item.id) ?? [],
    }));
  }

  private async messageViews(
    messages: TiplineMessage[],
    languageCode?: string,
  ): Promise<MessageView[]> {
    const ids = messages.map((message) => message.id);
    const [resolved, perLanguage] = await Promise.all([
      this.translations.resolve(MESSAGE_ENTITY, ids, languageCode),
      this.translations.forAdmin(MESSAGE_ENTITY, ids, ['text']),
    ]);
    return messages.map((message) => ({
      message,
      text: resolved.get(message.id)?.text ?? '',
      translations: perLanguage.get(message.id) ?? [],
    }));
  }
}
