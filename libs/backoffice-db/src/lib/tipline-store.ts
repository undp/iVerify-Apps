import { EntityManager, In } from 'typeorm';
import { DatabaseAccess, managerOf } from './database-access';
import { Language } from './entities/language.entity';
import {
  TIPLINE_SETTINGS_ID,
  TiplineConversation,
  TiplineMenuItem,
  TiplineMessage,
  TiplineSettings,
} from './entities/tipline.entity';
import { Translation } from './entities/translation.entity';
import {
  TIPLINE_TEXTS,
  TiplineChannel,
  TiplineChannelStatus,
} from './tipline-rules';

const ENGLISH = 'en';

/** The column that switches each channel on, and the defaults for a database that has no settings row yet. */
const ENABLED_FIELD = {
  whatsapp: 'whatsappEnabled',
  messenger: 'messengerEnabled',
} as const satisfies Record<TiplineChannel, keyof TiplineSettings>;
const ENABLED_BY_DEFAULT: Record<TiplineChannel, boolean> = {
  whatsapp: true,
  messenger: false,
};

/** The channels whose status triage records. */
export type StatusChannel = TiplineChannel;

export interface BotMenuItem {
  id: string;
  /** submit_claim asks for a claim; reply answers with a fixed text */
  kind: string;
  label: string;
  reply: string;
}

/**
 * What a tipline bot reads from the backoffice database (whether its channel is switched on, its menu and messages, as
 * admins set them in the backoffice) and the little it writes there (where each person is in the conversation, and
 * whether the platform answered).
 */
export class TiplineStore {
  constructor(private readonly access: DatabaseAccess) {}

  async channelEnabled(channel: TiplineChannel): Promise<boolean> {
    const manager = await managerOf(this.access);
    const settings = await manager
      .getRepository(TiplineSettings)
      .findOne({ where: { id: TIPLINE_SETTINGS_ID } });
    return settings
      ? settings[ENABLED_FIELD[channel]]
      : ENABLED_BY_DEFAULT[channel];
  }

  /** The code of the system's default language, which the bot speaks; English when none is marked. */
  async defaultLanguage(): Promise<string> {
    const manager = await managerOf(this.access);
    const language = await manager
      .getRepository(Language)
      .findOne({ where: { isDefault: true } });
    return language?.code ?? ENGLISH;
  }

  /** The messages the bot sends, by key, in one language (each falling back through its base languages to English). */
  async botTexts(languageCode?: string): Promise<Record<string, string>> {
    const manager = await managerOf(this.access);
    const messages = await manager.getRepository(TiplineMessage).find();
    const resolved = await this.resolve(
      manager,
      TIPLINE_TEXTS.message,
      messages.map((message) => message.id),
      languageCode,
    );
    return Object.fromEntries(
      messages.map((message) => [
        message.key,
        resolved.get(message.id)?.['text'] ?? '',
      ]),
    );
  }

  /** The menu the bot offers, in order, in one language. */
  async botMenu(languageCode?: string): Promise<BotMenuItem[]> {
    const manager = await managerOf(this.access);
    const items = await manager
      .getRepository(TiplineMenuItem)
      .find({ order: { position: 'ASC', createdAt: 'ASC' } });
    const resolved = await this.resolve(
      manager,
      TIPLINE_TEXTS.menuItem,
      items.map((item) => item.id),
      languageCode,
    );
    return items.map((item) => ({
      id: item.id,
      kind: item.kind,
      label: resolved.get(item.id)?.['label'] ?? '',
      reply: resolved.get(item.id)?.['reply'] ?? '',
    }));
  }

  /** Where a person is in the conversation (`idle` when they are new). People are known by a hash, never a number. */
  async conversationState(userKey: string): Promise<string> {
    const manager = await managerOf(this.access);
    const conversation = await manager
      .getRepository(TiplineConversation)
      .findOne({ where: { userKey } });
    return conversation?.state ?? 'idle';
  }

  async setConversationState(userKey: string, state: string): Promise<void> {
    const manager = await managerOf(this.access);
    await manager
      .getRepository(TiplineConversation)
      .upsert({ userKey, state }, ['userKey']);
  }

  /** Keeps what triage found out about a channel's account, for the backoffice to show. */
  async recordStatus(
    channel: StatusChannel,
    status: TiplineChannelStatus,
  ): Promise<void> {
    const manager = await managerOf(this.access);
    const columns =
      channel === 'whatsapp'
        ? { whatsappStatus: status, whatsappCheckedAt: new Date() }
        : { messengerStatus: status, messengerCheckedAt: new Date() };
    await manager
      .getRepository(TiplineSettings)
      .update({ id: TIPLINE_SETTINGS_ID }, columns);
  }

  /**
   * The language followed by its base language, that language's base, and so on up to English. A code that is not
   * a language of the system gives English alone. The same rule as the backoffice's LanguagesService.chainFor.
   */
  async languageChain(code: string | undefined): Promise<Language[]> {
    const manager = await managerOf(this.access);
    const all = await manager.getRepository(Language).find();
    const byId = new Map(all.map((language) => [language.id, language]));
    const english = all.find((language) => language.code === ENGLISH);
    if (!english) return [];

    const wanted = (code ?? ENGLISH).trim().toLowerCase();
    let current = all.find((language) => language.code === wanted);
    const chain: Language[] = [];
    // The length limit only matters if the data were ever corrupted into a loop
    while (current && !chain.includes(current) && chain.length <= all.length) {
      chain.push(current);
      current = current.baseLanguageId
        ? byId.get(current.baseLanguageId)
        : undefined;
    }
    return chain.length ? chain : [english];
  }

  /** Each entity's texts in one language: the row from the language nearest the front of the chain wins. */
  private async resolve(
    manager: EntityManager,
    entityType: string,
    entityIds: string[],
    languageCode: string | undefined,
  ): Promise<Map<string, Record<string, string>>> {
    const result = new Map<string, Record<string, string>>(
      entityIds.map((id) => [id, {}]),
    );
    if (!entityIds.length) return result;

    const chain = await this.languageChain(languageCode);
    if (!chain.length) return result;
    const rows = await manager.getRepository(Translation).find({
      where: {
        entityType,
        entityId: In(entityIds),
        languageId: In(chain.map((language) => language.id)),
      },
    });
    const rank = new Map(chain.map((language, index) => [language.id, index]));

    const best = new Map<string, Translation>();
    for (const row of rows) {
      const key = `${row.entityId}|${row.field}`;
      const current = best.get(key);
      if (
        !current ||
        (rank.get(row.languageId) ?? Infinity) <
          (rank.get(current.languageId) ?? Infinity)
      ) {
        best.set(key, row);
      }
    }
    for (const row of best.values()) {
      const texts = result.get(row.entityId);
      if (texts) texts[row.field] = row.value;
    }
    return result;
  }
}
