import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { Language, Translation } from '@iverify/backoffice-db';
import { ENGLISH, LanguagesService } from '../languages/languages.service';

/** The texts of one language for one record: a field is missing when the language has not written it. */
export type OwnTexts = Record<string, string>;

/** A change to the texts one language has written. A field set to null (or empty) goes back to being inherited. */
export interface TextChange {
  languageCode: string;
  fields: Record<string, string | null | undefined>;
}

/** One language's view of a record's texts, for the admin form with one input per language. */
export interface LanguageTexts {
  languageCode: string;
  texts: Record<string, string>;
  /** True for a field this language has not written, whose text comes from its base language */
  inherited: Record<string, boolean>;
}

const key = (entityId: string, field: string) => `${entityId}\u0000${field}`;

/** What really changes: per language and field, the old text and the new one (null when there is none). */
export type TextDiff = Record<
  string,
  Record<string, [string | null, string | null]>
>;

/**
 * Keeps only the parts of the requested changes that differ from what the languages have written
 * now, so saving the same text again changes nothing and is not recorded.
 */
export function diffTexts(
  before: Record<string, OwnTexts>,
  changes: TextChange[],
): { changes: TextChange[]; diff: TextDiff } {
  const kept: TextChange[] = [];
  const diff: TextDiff = {};

  for (const change of changes) {
    const code = change.languageCode.trim().toLowerCase();
    const fields: TextChange['fields'] = {};
    for (const [field, raw] of Object.entries(change.fields)) {
      if (raw === undefined) continue;
      const next = raw === null ? '' : raw.trim();
      const old = before[code]?.[field] ?? '';
      if (next === old) continue;
      fields[field] = next;
      (diff[code] ??= {})[field] = [old || null, next || null];
    }
    if (Object.keys(fields).length) kept.push({ languageCode: code, fields });
  }
  return { changes: kept, diff };
}

/**
 * Texts that admins write per language (verdict names, checklist items, ...). A language that has
 * not written a text uses its base language's, and so on up to English.
 */
@Injectable()
export class TranslationsService {
  constructor(
    @InjectRepository(Translation)
    private readonly translations: Repository<Translation>,
    private readonly languages: LanguagesService,
  ) {}

  /** The texts as the given language shows them: its own where it has them, otherwise from its base. */
  async resolve(
    entityType: string,
    entityIds: string[],
    languageCode: string | undefined,
  ): Promise<Map<string, Record<string, string>>> {
    const result = new Map<string, Record<string, string>>(
      entityIds.map((id) => [id, {}]),
    );
    if (!entityIds.length) return result;

    const chain = await this.languages.chainFor(languageCode);
    const rows = await this.translations.find({
      where: {
        entityType,
        entityId: In(entityIds),
        languageId: In(chain.map((language) => language.id)),
      },
    });
    const rank = new Map(chain.map((language, index) => [language.id, index]));

    // The row from the language nearest the front of the chain wins
    const best = new Map<string, Translation>();
    for (const row of rows) {
      const k = key(row.entityId, row.field);
      const current = best.get(k);
      if (!current || rank.get(row.languageId) < rank.get(current.languageId)) {
        best.set(k, row);
      }
    }
    for (const row of best.values()) {
      result.get(row.entityId)[row.field] = row.value;
    }
    return result;
  }

  /**
   * Every language's texts for the records, with whether each text is its own or inherited, in the
   * order languages were added.
   */
  async forAdmin(
    entityType: string,
    entityIds: string[],
    fields: string[],
  ): Promise<Map<string, LanguageTexts[]>> {
    const result = new Map<string, LanguageTexts[]>();
    if (!entityIds.length) return result;

    const languages = await this.languages.findAll();
    const byId = new Map(languages.map((language) => [language.id, language]));
    const rows = await this.translations.find({
      where: { entityType, entityId: In(entityIds) },
    });
    const own = new Map(
      rows.map((row) => [
        `${row.languageId}\u0000${key(row.entityId, row.field)}`,
        row.value,
      ]),
    );

    const lookUp = (language: Language, entityId: string, field: string) => {
      const seen = new Set<string>();
      for (
        let current: Language | undefined = language;
        current && !seen.has(current.id);
        current = current.baseLanguageId
          ? byId.get(current.baseLanguageId)
          : undefined
      ) {
        seen.add(current.id);
        const value = own.get(`${current.id}\u0000${key(entityId, field)}`);
        if (value !== undefined) return value;
      }
      return '';
    };

    for (const entityId of entityIds) {
      result.set(
        entityId,
        languages.map((language) => {
          const texts: Record<string, string> = {};
          const inherited: Record<string, boolean> = {};
          for (const field of fields) {
            const ownValue = own.get(
              `${language.id}\u0000${key(entityId, field)}`,
            );
            inherited[field] = ownValue === undefined;
            texts[field] =
              ownValue ??
              (language.baseLanguageId
                ? lookUp(byId.get(language.baseLanguageId), entityId, field)
                : '');
          }
          return { languageCode: language.code, texts, inherited };
        }),
      );
    }
    return result;
  }

  /** The texts each language has written itself for one record (nothing inherited). */
  async ownTexts(
    entityType: string,
    entityId: string,
    manager?: EntityManager,
  ): Promise<Record<string, OwnTexts>> {
    const repository = manager
      ? manager.getRepository(Translation)
      : this.translations;
    const rows = await repository.find({
      where: { entityType, entityId },
      relations: { language: true },
    });
    const result: Record<string, OwnTexts> = {};
    for (const row of rows) {
      (result[row.language.code] ??= {})[row.field] = row.value;
    }
    return result;
  }

  /**
   * Saves the changes in the transaction of `manager`. A language that is not in the system, the same
   * language twice, or a missing English text for a field in `requiredInEnglish` is refused, because
   * English is where every chain ends and a record must always have a text to fall back to.
   */
  async apply(
    entityType: string,
    entityId: string,
    changes: TextChange[],
    options: {
      requiredInEnglish: string[];
      maxLength: Record<string, number>;
      /**
       * Refuses an English text that another record of the same type already has, ignoring case. `among` limits the
       * other records to these IDs (for the criteria of one checklist); `message` words the refusal.
       */
      unique?: {
        field: string;
        among?: string[];
        message: (text: string) => string;
      };
    },
    manager: EntityManager,
  ): Promise<void> {
    const languages = await this.languages.findAll();
    const seen = new Set<string>();
    const upserts: Partial<Translation>[] = [];
    const removals: { languageId: string; field: string }[] = [];

    for (const change of changes) {
      const code = change.languageCode.trim().toLowerCase();
      const language = languages.find((candidate) => candidate.code === code);
      if (!language) {
        throw new BadRequestException(
          `"${change.languageCode}" is not a language of the system`,
        );
      }
      if (seen.has(code)) {
        throw new BadRequestException(
          `The texts for "${code}" are given more than once`,
        );
      }
      seen.add(code);

      for (const [field, raw] of Object.entries(change.fields)) {
        if (raw === undefined) continue;
        const value = raw === null ? '' : raw.trim();
        const limit = options.maxLength[field];
        if (limit && value.length > limit) {
          throw new BadRequestException(
            `The ${field} must be at most ${limit} characters`,
          );
        }
        if (value) {
          upserts.push({
            languageId: language.id,
            entityType,
            entityId,
            field,
            value,
          });
        } else {
          removals.push({ languageId: language.id, field });
        }
      }
    }

    if (upserts.length) {
      await manager
        .createQueryBuilder()
        .insert()
        .into(Translation)
        .values(upserts.map((row) => ({ ...row, updatedAt: new Date() })))
        .orUpdate(
          ['value', 'updatedAt'],
          ['languageId', 'entityType', 'entityId', 'field'],
        )
        .execute();
    }
    for (const removal of removals) {
      await manager.delete(Translation, { entityType, entityId, ...removal });
    }

    const english = languages.find((language) => language.code === ENGLISH);
    const unique = options.unique;
    const newText = unique
      ? upserts.find(
          (row) => row.languageId === english.id && row.field === unique.field,
        )?.value
      : undefined;
    if (unique && newText && (unique.among?.length ?? 1) > 0) {
      const query = manager
        .createQueryBuilder(Translation, 'text')
        .where('text.entityType = :entityType', { entityType })
        .andWhere('text.field = :field', { field: unique.field })
        .andWhere('text.languageId = :languageId', { languageId: english.id })
        .andWhere('text.entityId <> :entityId', { entityId })
        .andWhere('LOWER(text.value) = LOWER(:value)', { value: newText });
      if (unique.among) {
        query.andWhere('text.entityId IN (:...among)', { among: unique.among });
      }
      if ((await query.getCount()) > 0) {
        throw new ConflictException(unique.message(newText));
      }
    }
    const written = await manager.find(Translation, {
      where: { entityType, entityId, languageId: english.id },
    });
    for (const field of options.requiredInEnglish) {
      if (!written.some((row) => row.field === field)) {
        throw new BadRequestException(`The English ${field} is required`);
      }
    }
  }

  /** Removes every text of a record, for when the record itself is deleted. */
  async removeAll(
    entityType: string,
    entityId: string,
    manager: EntityManager,
  ): Promise<void> {
    await manager.delete(Translation, { entityType, entityId });
  }
}
