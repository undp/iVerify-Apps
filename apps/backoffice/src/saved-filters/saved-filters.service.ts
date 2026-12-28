import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  isStoryFlag,
  SavedFilter,
  SavedFilterScope,
} from '@iverify/backoffice-db';
import { AuditService } from '../audit/audit.service';
import { Caller } from '../common/caller';
import { isUuid } from '../common/uuid';
import {
  diffTexts,
  LanguageTexts,
  TextChange,
  TranslationsService,
} from '../translations/translations.service';

const ENTITY = 'saved_filter';
const FIELDS = ['name'];
export const SAVED_FILTER_LIMITS = { name: 100, value: 200 };
const COLOUR_PATTERN = /^#[0-9a-fA-F]{6}$/;
/** The time period shortcuts of the lists */
export const PERIODS = ['day', 'week', 'twoWeeks', 'month'] as const;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The filters each list has, by the names its address uses. `period` is a time period as a shortcut (day, week, ...),
 * which stays "the last week" whenever the saved filter is used; `from` and `to` are fixed dates.
 */
export const FILTER_KEYS: Record<SavedFilterScope, readonly string[]> = {
  intake: ['q', 'channel', 'period', 'from', 'to'],
  story: [
    'q',
    'status',
    'category',
    'verdict',
    'channel',
    'assignee',
    'tag',
    'flag',
    'period',
    'from',
    'to',
  ],
};

/** The name of a saved filter in one language. Left out stays as it is; null or empty goes back to inherited. */
export interface SavedFilterTexts {
  languageCode: string;
  name?: string | null;
}

export interface NewSavedFilter {
  scope: SavedFilterScope;
  colour: string;
  filters: Record<string, string>;
  translations: SavedFilterTexts[];
}

export interface SavedFilterChanges {
  colour?: string;
  translations?: SavedFilterTexts[];
}

/** A saved filter with its name as one language shows it, and every language's name for the admin form. */
export interface SavedFilterView {
  savedFilter: SavedFilter;
  name: string;
  translations: LanguageTexts[];
}

const toTextChanges = (texts: SavedFilterTexts[]): TextChange[] =>
  texts.map(({ languageCode, name }) => ({ languageCode, fields: { name } }));

/** The folders under Intake and Stories: sets of list filters that an admin saved for everyone to use. */
@Injectable()
export class SavedFiltersService {
  constructor(
    @InjectRepository(SavedFilter)
    private readonly savedFilters: Repository<SavedFilter>,
    private readonly translations: TranslationsService,
    private readonly audit: AuditService,
  ) {}

  /** In list order, with names as the language shows them (default English); one list when `scope` is given. */
  async list(
    scope?: SavedFilterScope,
    languageCode?: string,
  ): Promise<SavedFilterView[]> {
    const found = await this.savedFilters.find({
      where: scope ? { scope } : {},
      order: { scope: 'ASC', position: 'ASC', createdAt: 'ASC' },
    });
    return this.view(found, languageCode);
  }

  /**
   * The names of the saved filters of the Stories list that filter by this verdict or category, in list order. A filter
   * keeps the id, so one that outlives its verdict or category would show nothing: they are not deleted while one uses them.
   */
  async namesUsing(key: 'verdict' | 'category', id: string): Promise<string[]> {
    const found = await this.savedFilters
      .createQueryBuilder('saved')
      .where('saved.scope = :scope', { scope: 'story' })
      .andWhere('saved.filters ->> :key = :id', { key, id })
      .orderBy('saved.position', 'ASC')
      .getMany();
    if (!found.length) return [];
    const texts = await this.translations.resolve(
      ENTITY,
      found.map((item) => item.id),
      undefined,
    );
    return found.map(
      (item) => texts.get(item.id)?.['name'] || 'a filter without a name',
    );
  }

  async get(id: string, languageCode?: string): Promise<SavedFilterView> {
    const found = await this.getEntity(id);
    return (await this.view([found], languageCode))[0];
  }

  async create(input: NewSavedFilter, by: Caller): Promise<SavedFilterView> {
    const colour = this.cleanColour(input.colour);
    const filters = this.cleanFilters(input.scope, input.filters);
    const id = await this.savedFilters.manager.transaction(async (manager) => {
      const last = await manager
        .createQueryBuilder(SavedFilter, 'saved')
        .select('MAX(saved.position)', 'max')
        .where('saved.scope = :scope', { scope: input.scope })
        .getRawOne<{ max: number | null }>();
      const saved = await manager.save(
        manager.create(SavedFilter, {
          scope: input.scope,
          colour,
          filters,
          position: (last?.max ?? 0) + 1,
        }),
      );
      await this.translations.apply(
        ENTITY,
        saved.id,
        toTextChanges(input.translations),
        { requiredInEnglish: ['name'], maxLength: SAVED_FILTER_LIMITS },
        manager,
      );
      await this.audit.record(
        {
          by,
          action: 'saved_filter.created',
          entityType: ENTITY,
          entityId: saved.id,
          changes: {
            scope: input.scope,
            colour,
            filters,
            texts: diffTexts({}, toTextChanges(input.translations)).diff,
          },
        },
        manager,
      );
      return saved.id;
    });
    return this.get(id);
  }

  /** The name in any language and the colour can change; the filters themselves are fixed once saved. */
  async update(
    id: string,
    changes: SavedFilterChanges,
    by: Caller,
  ): Promise<SavedFilterView> {
    const existing = await this.getEntity(id);
    const changed: Record<string, unknown> = {};
    let colour: string | undefined;
    if (changes.colour !== undefined) {
      const clean = this.cleanColour(changes.colour);
      if (clean !== existing.colour) {
        colour = clean;
        changed.colour = [existing.colour, clean];
      }
    }
    const before = await this.translations.ownTexts(ENTITY, id);
    const texts = diffTexts(before, toTextChanges(changes.translations ?? []));
    if (texts.changes.length) changed.texts = texts.diff;
    if (!Object.keys(changed).length) return this.get(id);

    await this.savedFilters.manager.transaction(async (manager) => {
      if (colour) await manager.update(SavedFilter, { id }, { colour });
      if (texts.changes.length) {
        await this.translations.apply(
          ENTITY,
          id,
          texts.changes,
          { requiredInEnglish: ['name'], maxLength: SAVED_FILTER_LIMITS },
          manager,
        );
      }
      await this.audit.record(
        {
          by,
          action: 'saved_filter.updated',
          entityType: ENTITY,
          entityId: id,
          changes: changed,
        },
        manager,
      );
    });
    return this.get(id);
  }

  async remove(id: string, by: Caller): Promise<boolean> {
    const existing = await this.getEntity(id);
    const own = await this.translations.ownTexts(ENTITY, id);
    await this.savedFilters.manager.transaction(async (manager) => {
      await this.translations.removeAll(ENTITY, id, manager);
      await manager.delete(SavedFilter, { id });
      // Close the gap in the numbering of its list
      await manager.query(
        `UPDATE "saved_filters" s SET "position" = r.n
         FROM (SELECT "id", row_number() OVER (ORDER BY "position", "createdAt") AS n
               FROM "saved_filters" WHERE "scope" = $1) r
         WHERE s."id" = r."id" AND s."position" <> r.n`,
        [existing.scope],
      );
      await this.audit.record(
        {
          by,
          action: 'saved_filter.deleted',
          entityType: ENTITY,
          entityId: id,
          changes: {
            scope: existing.scope,
            name: own['en']?.['name'] ?? null,
            filters: existing.filters,
          },
        },
        manager,
      );
    });
    return true;
  }

  private async getEntity(id: string): Promise<SavedFilter> {
    const found = isUuid(id)
      ? await this.savedFilters.findOne({ where: { id } })
      : null;
    if (!found) throw new NotFoundException('Saved filter not found');
    return found;
  }

  private cleanColour(colour: string): string {
    const value = colour.trim();
    if (!COLOUR_PATTERN.test(value)) {
      throw new BadRequestException(
        'The colour must be a hex colour such as #2e7d32',
      );
    }
    return value.toLowerCase();
  }

  /** Only the filters the list has, each with a value; at least one, or there is nothing to save. */
  private cleanFilters(
    scope: SavedFilterScope,
    filters: Record<string, string>,
  ): Record<string, string> {
    const allowed = FILTER_KEYS[scope];
    const clean: Record<string, string> = {};
    for (const [key, raw] of Object.entries(filters)) {
      if (!allowed.includes(key)) {
        throw new BadRequestException(
          `${key} is not a filter of the ${scope} list`,
        );
      }
      const value = String(raw).trim();
      if (value.length > SAVED_FILTER_LIMITS.value) {
        throw new BadRequestException(`The value of ${key} is too long`);
      }
      if (key === 'flag' && value && !isStoryFlag(value)) {
        throw new BadRequestException(
          'The flag must be sensitive or manipulation',
        );
      }
      if (key === 'period' && value && !PERIODS.some((p) => p === value)) {
        throw new BadRequestException(
          `The period must be one of ${PERIODS.join(', ')}`,
        );
      }
      if (
        (key === 'from' || key === 'to') &&
        value &&
        !DATE_PATTERN.test(value)
      ) {
        throw new BadRequestException(
          `${key} must be a date such as 2026-10-15`,
        );
      }
      if (value) clean[key] = value;
    }
    if (clean['period'] && (clean['from'] || clean['to'])) {
      throw new BadRequestException(
        'Use a period or fixed dates for the time, not both',
      );
    }
    if (!Object.keys(clean).length) {
      throw new BadRequestException('Choose at least one filter to save');
    }
    return clean;
  }

  private async view(
    found: SavedFilter[],
    languageCode?: string,
  ): Promise<SavedFilterView[]> {
    const ids = found.map((item) => item.id);
    const [resolved, perLanguage] = await Promise.all([
      this.translations.resolve(ENTITY, ids, languageCode),
      this.translations.forAdmin(ENTITY, ids, FIELDS),
    ]);
    return found.map((savedFilter) => ({
      savedFilter,
      name: resolved.get(savedFilter.id).name ?? '',
      translations: perLanguage.get(savedFilter.id) ?? [],
    }));
  }
}
