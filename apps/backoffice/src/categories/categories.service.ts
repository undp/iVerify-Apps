import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { SavedFiltersService } from '../saved-filters/saved-filters.service';
import { Caller } from '../common/caller';
import { planReorder } from '../common/ordered-list';
import { isUuid } from '../common/uuid';
import { Category, Story } from '@iverify/backoffice-db';
import {
  diffTexts,
  LanguageTexts,
  TextChange,
  TranslationsService,
} from '../translations/translations.service';

const ENTITY = 'category';
const FIELDS = ['name', 'description'];
export const CATEGORY_LIMITS = { name: 100, description: 500 };

/** The texts of a category in one language. A field left out stays as it is; null or empty goes back to inherited. */
export interface CategoryTexts {
  languageCode: string;
  name?: string | null;
  description?: string | null;
}

export interface NewCategory {
  translations: CategoryTexts[];
}

export interface CategoryChanges {
  translations?: CategoryTexts[];
}

/** A category with its texts as one language shows them, and every language's texts for the admin form. */
export interface CategoryView {
  category: Category;
  name: string;
  description: string;
  translations: LanguageTexts[];
}

const toTextChanges = (texts: CategoryTexts[]): TextChange[] =>
  texts.map(({ languageCode, name, description }) => ({
    languageCode,
    fields: { name, description },
  }));

const isForeignKeyRefusal = (error: unknown): boolean => {
  // 23001 is ON DELETE RESTRICT, 23503 the other foreign key refusals
  const code = (error as { driverError?: { code?: string } })?.driverError
    ?.code;
  return code === '23001' || code === '23503';
};

const taken = (name: string) => `A category named "${name}" already exists`;

/** The topics stories are filed under, configured by admins. */
@Injectable()
export class CategoriesService {
  constructor(
    @InjectRepository(Category)
    private readonly categories: Repository<Category>,
    private readonly translations: TranslationsService,
    private readonly audit: AuditService,
    private readonly savedFilters: SavedFiltersService,
  ) {}

  /** How many stories are filed under the category, archived ones too: they stop it from being removed. */
  countStories(categoryId: string): Promise<number> {
    return this.categories.manager
      .createQueryBuilder(Story, 'story')
      .where('story.categoryId = :categoryId', { categoryId })
      .getCount();
  }

  /** In list order, with names and descriptions as the language shows them (default English). */
  async list(languageCode?: string): Promise<CategoryView[]> {
    const categories = await this.categories.find({
      order: { position: 'ASC' },
    });
    return this.view(categories, languageCode);
  }

  async get(id: string, languageCode?: string): Promise<CategoryView> {
    const category = await this.getEntity(id);
    return (await this.view([category], languageCode))[0];
  }

  async create(input: NewCategory, by: Caller): Promise<CategoryView> {
    const id = await this.categories.manager.transaction(async (manager) => {
      const last = await manager.maximum(Category, 'position');
      const category = await manager.save(
        manager.create(Category, { position: (last ?? 0) + 1 }),
      );
      await this.translations.apply(
        ENTITY,
        category.id,
        toTextChanges(input.translations),
        {
          requiredInEnglish: ['name'],
          maxLength: CATEGORY_LIMITS,
          unique: { field: 'name', message: taken },
        },
        manager,
      );
      await this.audit.record(
        {
          by,
          action: 'category.created',
          entityType: ENTITY,
          entityId: category.id,
          changes: {
            texts: diffTexts({}, toTextChanges(input.translations)).diff,
          },
        },
        manager,
      );
      return category.id;
    });
    return this.get(id);
  }

  async update(
    id: string,
    changes: CategoryChanges,
    by: Caller,
  ): Promise<CategoryView> {
    await this.getEntity(id);
    const before = await this.translations.ownTexts(ENTITY, id);
    const texts = diffTexts(before, toTextChanges(changes.translations ?? []));
    if (!texts.changes.length) return this.get(id);

    await this.categories.manager.transaction(async (manager) => {
      await this.translations.apply(
        ENTITY,
        id,
        texts.changes,
        {
          requiredInEnglish: ['name'],
          maxLength: CATEGORY_LIMITS,
          unique: { field: 'name', message: taken },
        },
        manager,
      );
      await this.audit.record(
        {
          by,
          action: 'category.updated',
          entityType: ENTITY,
          entityId: id,
          changes: { texts: texts.diff },
        },
        manager,
      );
    });
    return this.get(id);
  }

  /** Puts the categories in the given order, which must list every category once. */
  async reorder(ids: string[], by: Caller): Promise<CategoryView[]> {
    const current = await this.categories.find({ order: { position: 'ASC' } });
    const plan = planReorder(
      current.map((category) => category.id),
      ids,
    );
    if (plan) {
      await this.categories.manager.transaction(async (manager) => {
        for (const { id, position } of plan) {
          await manager.update(Category, { id }, { position });
        }
        await this.audit.record(
          {
            by,
            action: 'category.reordered',
            entityType: ENTITY,
            entityId: 'list',
            changes: { order: ids },
          },
          manager,
        );
      });
    }
    return this.list();
  }

  /** Refused while a story is filed under the category. */
  async remove(id: string, by: Caller): Promise<boolean> {
    await this.getEntity(id);
    // A saved filter keeps the id of its category, and would show nothing without it
    const folders = await this.savedFilters.namesUsing('category', id);
    if (folders.length) {
      throw new ConflictException(
        `Saved filters use this category (${folders.join(', ')}). Delete them first`,
      );
    }
    const own = await this.translations.ownTexts(ENTITY, id);

    try {
      await this.categories.manager.transaction(async (manager) => {
        await this.translations.removeAll(ENTITY, id, manager);
        await manager.delete(Category, { id });
        // Close the gap in the numbering
        await manager.query(
          `UPDATE "categories" c SET "position" = r.n
           FROM (SELECT "id", row_number() OVER (ORDER BY "position", "createdAt") AS n FROM "categories") r
           WHERE c."id" = r."id" AND c."position" <> r.n`,
        );
        await this.audit.record(
          {
            by,
            action: 'category.deleted',
            entityType: ENTITY,
            entityId: id,
            changes: { name: own['en']?.['name'] ?? null },
          },
          manager,
        );
      });
    } catch (error) {
      if (isForeignKeyRefusal(error)) {
        throw new ConflictException(
          'Stories are filed under this category. Give them another category first',
        );
      }
      throw error;
    }
    return true;
  }

  private async getEntity(id: string): Promise<Category> {
    const category = isUuid(id)
      ? await this.categories.findOne({ where: { id } })
      : null;
    if (!category) throw new NotFoundException('Category not found');
    return category;
  }

  private async view(
    categories: Category[],
    languageCode?: string,
  ): Promise<CategoryView[]> {
    const ids = categories.map((category) => category.id);
    const [resolved, perLanguage] = await Promise.all([
      this.translations.resolve(ENTITY, ids, languageCode),
      this.translations.forAdmin(ENTITY, ids, FIELDS),
    ]);
    return categories.map((category) => ({
      category,
      name: resolved.get(category.id).name ?? '',
      description: resolved.get(category.id).description ?? '',
      translations: perLanguage.get(category.id) ?? [],
    }));
  }
}
