import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { Caller } from '../common/caller';
import { Language } from '../database/entities/language.entity';

export const ENGLISH = 'en';
export const LANGUAGE_CODE_PATTERN = /^[a-z]{2,3}(-[a-z0-9]{2,8}){0,2}$/;
export const MAX_LANGUAGE_NAME_LENGTH = 100;

export const normaliseLanguageCode = (code: string): string =>
  code.trim().toLowerCase();

export interface NewLanguage {
  code: string;
  name: string;
  baseLanguageId: string;
}

export interface LanguageChanges {
  name?: string;
  baseLanguageId?: string;
}

/**
 * The system's languages. English is the end of every chain: a language falls back to its base
 * language, that language's base, and so on until English.
 */
@Injectable()
export class LanguagesService {
  constructor(
    @InjectRepository(Language)
    private readonly languages: Repository<Language>,
    private readonly audit: AuditService,
  ) {}

  /** In the order they were added: English, French, Spanish, then the custom ones. */
  findAll(): Promise<Language[]> {
    return this.languages.find({ order: { createdAt: 'ASC', code: 'ASC' } });
  }

  async getById(id: string): Promise<Language> {
    const language = await this.languages.findOne({ where: { id } });
    if (!language) throw new NotFoundException('Language not found');
    return language;
  }

  findByCode(code: string): Promise<Language | null> {
    return this.languages.findOne({
      where: { code: normaliseLanguageCode(code) },
    });
  }

  /**
   * The language followed by its base language, that language's base, and so on up to English.
   * A code that is not a language of the system gives English alone, so a client that remembers a
   * language an admin has since removed still gets texts.
   */
  async chainFor(code: string | undefined): Promise<Language[]> {
    const all = await this.findAll();
    const byId = new Map(all.map((language) => [language.id, language]));
    const english = all.find((language) => language.code === ENGLISH);
    if (!english) return [];

    let current = all.find(
      (language) => language.code === normaliseLanguageCode(code ?? ENGLISH),
    );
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

  async create(input: NewLanguage, by: Caller): Promise<Language> {
    const code = normaliseLanguageCode(input.code);
    const name = input.name.trim();
    if (!LANGUAGE_CODE_PATTERN.test(code)) {
      throw new BadRequestException(
        'The language code must be a language code such as "pt" or "pt-cv": 2 or 3 letters, optionally followed by parts of letters or digits',
      );
    }
    this.assertValidName(name);
    if (await this.findByCode(code)) {
      throw new ConflictException('A language with this code already exists');
    }
    const base = await this.getById(input.baseLanguageId);

    const created = await this.languages.manager.transaction(
      async (manager) => {
        const language = await manager.save(
          manager.create(Language, {
            code,
            name,
            baseLanguageId: base.id,
            isBuiltIn: false,
          }),
        );
        await this.audit.record(
          {
            by,
            action: 'language.created',
            entityType: 'language',
            entityId: language.id,
            changes: { code, name, base: base.code },
          },
          manager,
        );
        return language;
      },
    );
    return this.getById(created.id);
  }

  async update(
    id: string,
    changes: LanguageChanges,
    by: Caller,
  ): Promise<Language> {
    const language = await this.getById(id);
    this.assertNotBuiltIn(language, 'changed');

    const data: { name?: string; baseLanguageId?: string } = {};
    const changed: Record<string, [string, string]> = {};

    const name = changes.name?.trim();
    if (name !== undefined && name !== language.name) {
      this.assertValidName(name);
      data.name = name;
      changed.name = [language.name, name];
    }
    if (
      changes.baseLanguageId &&
      changes.baseLanguageId !== language.baseLanguageId
    ) {
      const base = await this.getById(changes.baseLanguageId);
      await this.assertNoLoop(language, base);
      const oldBase = language.baseLanguageId
        ? (await this.getById(language.baseLanguageId)).code
        : '';
      data.baseLanguageId = base.id;
      changed.base = [oldBase, base.code];
    }
    if (!Object.keys(data).length) return language;

    await this.languages.manager.transaction(async (manager) => {
      await manager.update(Language, { id }, data);
      await this.audit.record(
        {
          by,
          action: 'language.updated',
          entityType: 'language',
          entityId: id,
          changes: changed,
        },
        manager,
      );
    });
    return this.getById(id);
  }

  /** Makes this the language new users and the website start in; the one that was is no longer. */
  async setDefault(id: string, by: Caller): Promise<Language> {
    const language = await this.getById(id);
    if (language.isDefault) return language;
    const before = (await this.findAll()).find((other) => other.isDefault);

    await this.languages.manager.transaction(async (manager) => {
      // The old one goes first, so there is never a moment with two (the database allows one)
      await manager.update(Language, { isDefault: true }, { isDefault: false });
      await manager.update(Language, { id }, { isDefault: true });
      await this.audit.record(
        {
          by,
          action: 'language.default_set',
          entityType: 'language',
          entityId: id,
          changes: { default: [before?.code ?? null, language.code] },
        },
        manager,
      );
    });
    return this.getById(id);
  }

  /** Removing a language also removes the texts written in it. */
  async remove(id: string, by: Caller): Promise<boolean> {
    const language = await this.getById(id);
    this.assertNotBuiltIn(language, 'removed');
    if (language.isDefault) {
      throw new ConflictException(
        `${language.name} is the default language. Make another language the default first`,
      );
    }

    const dependents = (await this.findAll()).filter(
      (other) => other.baseLanguageId === id,
    );
    if (dependents.length) {
      throw new ConflictException(
        `${language.name} is the base language of ${dependents
          .map((other) => other.name)
          .join(', ')}. Change their base language first`,
      );
    }
    // Once stories exist, a language that a story is written in will be refused here as well

    await this.languages.manager.transaction(async (manager) => {
      await manager.delete(Language, { id });
      await this.audit.record(
        {
          by,
          action: 'language.deleted',
          entityType: 'language',
          entityId: id,
          changes: { code: language.code, name: language.name },
        },
        manager,
      );
    });
    return true;
  }

  private assertNotBuiltIn(language: Language, verb: string): void {
    if (language.isBuiltIn) {
      throw new BadRequestException(
        `${language.name} is delivered with the system and cannot be ${verb}`,
      );
    }
  }

  private assertValidName(name: string): void {
    if (!name || name.length > MAX_LANGUAGE_NAME_LENGTH) {
      throw new BadRequestException(
        `The language name must be 1 to ${MAX_LANGUAGE_NAME_LENGTH} characters`,
      );
    }
  }

  /** The new base must not depend on the language, or the chain would go round in a circle. */
  private async assertNoLoop(
    language: Language,
    newBase: Language,
  ): Promise<void> {
    const chain = await this.chainFor(newBase.code);
    if (chain.some((link) => link.id === language.id)) {
      throw new BadRequestException(
        `${newBase.name} already depends on ${language.name}, so it cannot be its base language`,
      );
    }
  }
}
