import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { Caller } from '../common/caller';
import { planReorder } from '../common/ordered-list';
import { Criterion, CriterionKind } from '@iverify/backoffice-db';
import {
  diffTexts,
  LanguageTexts,
  TextChange,
  TranslationsService,
} from '../translations/translations.service';

const ENTITY = 'criterion';
const FIELDS = ['text'];
export const CRITERION_LIMITS = { text: 300 };
const taken = (text: string) =>
  `This criterion already exists in the checklist: "${text}"`;

/** The text of a checklist item in one language. Leave it out to keep it; null or empty goes back to inherited. */
export interface CriterionTexts {
  languageCode: string;
  text?: string | null;
}

export interface CriterionView {
  criterion: Criterion;
  text: string;
  translations: LanguageTexts[];
}

const toTextChanges = (texts: CriterionTexts[]): TextChange[] =>
  texts.map(({ languageCode, text }) => ({ languageCode, fields: { text } }));

/** The two checklists admins configure: the intake checklist and the editorial review checklist. */
@Injectable()
export class CriteriaService {
  constructor(
    @InjectRepository(Criterion)
    private readonly criteria: Repository<Criterion>,
    private readonly translations: TranslationsService,
    private readonly audit: AuditService,
  ) {}

  /** One checklist in list order, with the items in the language asked for (default English). */
  async list(
    kind: CriterionKind,
    languageCode?: string,
  ): Promise<CriterionView[]> {
    const criteria = await this.criteria.find({
      where: { kind },
      order: { position: 'ASC' },
    });
    return this.view(criteria, languageCode);
  }

  async get(id: string, languageCode?: string): Promise<CriterionView> {
    return (await this.view([await this.getEntity(id)], languageCode))[0];
  }

  async create(
    kind: CriterionKind,
    translations: CriterionTexts[],
    by: Caller,
  ): Promise<CriterionView> {
    const id = await this.criteria.manager.transaction(async (manager) => {
      const last = await manager.maximum(Criterion, 'position', { kind });
      const criterion = await manager.save(
        manager.create(Criterion, { kind, position: (last ?? 0) + 1 }),
      );
      await this.translations.apply(
        ENTITY,
        criterion.id,
        toTextChanges(translations),
        {
          requiredInEnglish: ['text'],
          maxLength: CRITERION_LIMITS,
          unique: {
            field: 'text',
            among: await this.idsOf(kind, manager),
            message: taken,
          },
        },
        manager,
      );
      await this.audit.record(
        {
          by,
          action: 'criterion.created',
          entityType: ENTITY,
          entityId: criterion.id,
          changes: {
            kind,
            texts: diffTexts({}, toTextChanges(translations)).diff,
          },
        },
        manager,
      );
      return criterion.id;
    });
    return this.get(id);
  }

  async update(
    id: string,
    translations: CriterionTexts[],
    by: Caller,
  ): Promise<CriterionView> {
    const criterion = await this.getEntity(id);
    const before = await this.translations.ownTexts(ENTITY, id);
    const texts = diffTexts(before, toTextChanges(translations));
    if (!texts.changes.length) return this.get(id);

    await this.criteria.manager.transaction(async (manager) => {
      await this.translations.apply(
        ENTITY,
        id,
        texts.changes,
        {
          requiredInEnglish: ['text'],
          maxLength: CRITERION_LIMITS,
          unique: {
            field: 'text',
            among: await this.idsOf(criterion.kind, manager),
            message: taken,
          },
        },
        manager,
      );
      await this.audit.record(
        {
          by,
          action: 'criterion.updated',
          entityType: ENTITY,
          entityId: id,
          changes: { kind: criterion.kind, texts: texts.diff },
        },
        manager,
      );
    });
    return this.get(id);
  }

  /** Puts one checklist in the given order, which must list every item of it once. */
  async reorder(
    kind: CriterionKind,
    ids: string[],
    by: Caller,
  ): Promise<CriterionView[]> {
    const current = await this.criteria.find({
      where: { kind },
      order: { position: 'ASC' },
    });
    const plan = planReorder(
      current.map((criterion) => criterion.id),
      ids,
    );
    if (plan) {
      await this.criteria.manager.transaction(async (manager) => {
        for (const { id, position } of plan) {
          await manager.update(Criterion, { id }, { position });
        }
        await this.audit.record(
          {
            by,
            action: 'criterion.reordered',
            entityType: ENTITY,
            entityId: `list:${kind}`,
            changes: { kind, order: ids },
          },
          manager,
        );
      });
    }
    return this.list(kind);
  }

  async remove(id: string, by: Caller): Promise<boolean> {
    const criterion = await this.getEntity(id);
    const own = await this.translations.ownTexts(ENTITY, id);

    await this.criteria.manager.transaction(async (manager) => {
      await this.translations.removeAll(ENTITY, id, manager);
      await manager.delete(Criterion, { id });
      // Close the gap in the numbering of that checklist
      await manager.query(
        `UPDATE "criteria" c SET "position" = r.n
         FROM (SELECT "id", row_number() OVER (ORDER BY "position", "createdAt") AS n FROM "criteria" WHERE "kind" = $1) r
         WHERE c."id" = r."id" AND c."position" <> r.n`,
        [criterion.kind],
      );
      await this.audit.record(
        {
          by,
          action: 'criterion.deleted',
          entityType: ENTITY,
          entityId: id,
          changes: { kind: criterion.kind, text: own['en']?.['text'] ?? null },
        },
        manager,
      );
    });
    return true;
  }

  /** The IDs of the criteria of one checklist, whose texts a new text has to differ from. */
  private async idsOf(
    kind: CriterionKind,
    manager: EntityManager,
  ): Promise<string[]> {
    const rows = await manager.find(Criterion, {
      where: { kind },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  private async getEntity(id: string): Promise<Criterion> {
    const criterion = await this.criteria.findOne({ where: { id } });
    if (!criterion) throw new NotFoundException('Checklist item not found');
    return criterion;
  }

  private async view(
    criteria: Criterion[],
    languageCode?: string,
  ): Promise<CriterionView[]> {
    const ids = criteria.map((criterion) => criterion.id);
    const [resolved, perLanguage] = await Promise.all([
      this.translations.resolve(ENTITY, ids, languageCode),
      this.translations.forAdmin(ENTITY, ids, FIELDS),
    ]);
    return criteria.map((criterion) => ({
      criterion,
      text: resolved.get(criterion.id).text ?? '',
      translations: perLanguage.get(criterion.id) ?? [],
    }));
  }
}
