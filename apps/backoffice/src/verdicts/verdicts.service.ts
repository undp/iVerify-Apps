import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { SavedFiltersService } from '../saved-filters/saved-filters.service';
import { Caller } from '../common/caller';
import { planReorder } from '../common/ordered-list';
import { inspectImage } from '../media/image-info';
import { Verdict } from '@iverify/backoffice-db';
import {
  diffTexts,
  LanguageTexts,
  TextChange,
  TranslationsService,
} from '../translations/translations.service';

const ENTITY = 'verdict';
const FIELDS = ['name', 'description'];
export const VERDICT_LIMITS = { name: 100, description: 500 };
const taken = (name: string) => `A verdict named "${name}" already exists`;
export const MAX_ICON_BYTES = 256 * 1024;
export const ICON_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
] as const;
const COLOUR_PATTERN = /^#[0-9a-fA-F]{6}$/;

/** The texts of a verdict in one language. A field left out stays as it is; null or empty goes back to inherited. */
export interface VerdictTexts {
  languageCode: string;
  name?: string | null;
  description?: string | null;
}

export interface NewVerdict {
  colour: string;
  translations: VerdictTexts[];
}

export interface VerdictChanges {
  colour?: string;
  translations?: VerdictTexts[];
}

/** A verdict with its texts as one language shows them, and every language's texts for the admin form. */
export interface VerdictView {
  verdict: Verdict;
  /** Where the icon can be fetched, or null while none has been uploaded */
  iconUrl: string | null;
  name: string;
  description: string;
  translations: LanguageTexts[];
}

/** The icon image as stored, to send to a browser. */
export interface VerdictIcon {
  data: Buffer;
  mimeType: string;
  updatedAt: Date;
}

/** A starting guess at whether the bytes really are the image type the client claims. */
function looksLike(mimeType: string, data: Buffer): boolean {
  switch (mimeType) {
    case 'image/png':
      return data
        .subarray(0, 8)
        .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    case 'image/jpeg':
      return data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
    case 'image/webp':
      return (
        data.subarray(0, 4).toString('latin1') === 'RIFF' &&
        data.subarray(8, 12).toString('latin1') === 'WEBP'
      );
    case 'image/svg+xml': {
      const text = data.toString('utf8').trimStart();
      return /^(<\?xml[^>]*\?>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE[^>]*>\s*)?<svg[\s>]/i.test(
        text,
      );
    }
    default:
      return false;
  }
}

/** The smallest side of a picture icon, in pixels. */
export const MIN_ICON_SIDE = 96;

/**
 * Whether an icon of a type that passed `looksLike` is the shape icons have: square, and for a picture at least
 * 96 pixels a side. An SVG is a drawing, so only its shape counts, and only when it says how big it is.
 */
function iconProblem(
  mimeType: string,
  data: Buffer,
): 'unreadable' | 'not-square' | 'too-small' | null {
  if (mimeType === 'image/svg+xml') {
    const root = /<svg\b[^>]*>/i.exec(data.toString('utf8'))?.[0] ?? '';
    const box =
      /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*["']/i.exec(
        root,
      );
    const width = /\swidth\s*=\s*["']([\d.]+)(?:px)?["']/i.exec(root);
    const height = /\sheight\s*=\s*["']([\d.]+)(?:px)?["']/i.exec(root);
    const size = box
      ? [Number(box[1]), Number(box[2])]
      : width && height
        ? [Number(width[1]), Number(height[1])]
        : null;
    return size && size[0] !== size[1] ? 'not-square' : null;
  }
  const info = inspectImage(data);
  if (!info) return 'unreadable';
  if (info.width !== info.height) return 'not-square';
  return info.width < MIN_ICON_SIDE ? 'too-small' : null;
}

const toTextChanges = (texts: VerdictTexts[]): TextChange[] =>
  texts.map(({ languageCode, name, description }) => ({
    languageCode,
    fields: { name, description },
  }));

@Injectable()
export class VerdictsService {
  constructor(
    @InjectRepository(Verdict) private readonly verdicts: Repository<Verdict>,
    private readonly translations: TranslationsService,
    private readonly audit: AuditService,
    private readonly savedFilters: SavedFiltersService,
  ) {}

  /** In list order, with names and descriptions as the language shows them (default English). */
  async list(languageCode?: string): Promise<VerdictView[]> {
    const verdicts = await this.verdicts.find({ order: { position: 'ASC' } });
    return this.view(verdicts, languageCode);
  }

  async get(id: string, languageCode?: string): Promise<VerdictView> {
    const verdict = await this.getEntity(id);
    return (await this.view([verdict], languageCode))[0];
  }

  async create(input: NewVerdict, by: Caller): Promise<VerdictView> {
    const colour = this.cleanColour(input.colour);

    const id = await this.verdicts.manager.transaction(async (manager) => {
      const last = await manager.maximum(Verdict, 'position');
      const verdict = await manager.save(
        manager.create(Verdict, { colour, position: (last ?? 0) + 1 }),
      );
      await this.translations.apply(
        ENTITY,
        verdict.id,
        toTextChanges(input.translations),
        {
          requiredInEnglish: ['name', 'description'],
          maxLength: VERDICT_LIMITS,
          unique: { field: 'name', message: taken },
        },
        manager,
      );
      await this.audit.record(
        {
          by,
          action: 'verdict.created',
          entityType: ENTITY,
          entityId: verdict.id,
          changes: {
            colour,
            texts: diffTexts({}, toTextChanges(input.translations)).diff,
          },
        },
        manager,
      );
      return verdict.id;
    });
    return this.get(id);
  }

  async update(
    id: string,
    changes: VerdictChanges,
    by: Caller,
  ): Promise<VerdictView> {
    const verdict = await this.getEntity(id);

    const data: { colour?: string } = {};
    const changed: Record<string, unknown> = {};
    if (changes.colour !== undefined) {
      const colour = this.cleanColour(changes.colour);
      if (colour !== verdict.colour) {
        data.colour = colour;
        changed.colour = [verdict.colour, colour];
      }
    }
    const before = await this.translations.ownTexts(ENTITY, id);
    const texts = diffTexts(before, toTextChanges(changes.translations ?? []));
    if (Object.keys(texts.diff).length) changed.texts = texts.diff;
    if (!Object.keys(changed).length) return this.get(id);

    await this.verdicts.manager.transaction(async (manager) => {
      if (Object.keys(data).length) await manager.update(Verdict, { id }, data);
      if (texts.changes.length) {
        await this.translations.apply(
          ENTITY,
          id,
          texts.changes,
          {
            requiredInEnglish: ['name', 'description'],
            maxLength: VERDICT_LIMITS,
            unique: { field: 'name', message: taken },
          },
          manager,
        );
      }
      await this.audit.record(
        {
          by,
          action: 'verdict.updated',
          entityType: ENTITY,
          entityId: id,
          changes: changed,
        },
        manager,
      );
    });
    return this.get(id);
  }

  /**
   * Sets the verdict's icon. Only PNG, JPEG, WebP and SVG images up to 256 KB are accepted, and the
   * bytes must look like the type claimed.
   */
  async setIcon(
    id: string,
    data: Buffer,
    mimeType: string,
    by: Caller,
  ): Promise<VerdictView> {
    await this.getEntity(id);
    const type = mimeType.split(';')[0].trim().toLowerCase();
    if (!(ICON_MIME_TYPES as readonly string[]).includes(type)) {
      throw new BadRequestException(
        'The icon must be a PNG, JPEG, WebP or SVG image',
      );
    }
    if (!data.length) throw new BadRequestException('The icon file is empty');
    if (data.length > MAX_ICON_BYTES) {
      throw new PayloadTooLargeException(
        `The icon must be at most ${MAX_ICON_BYTES / 1024} KB`,
      );
    }
    if (!looksLike(type, data)) {
      throw new BadRequestException(`The file is not a valid ${type} image`);
    }
    if (
      type === 'image/svg+xml' &&
      /<script|\son\w+\s*=|javascript:/i.test(data.toString('utf8'))
    ) {
      throw new BadRequestException('An SVG icon cannot contain scripts');
    }
    const problem = iconProblem(type, data);
    if (problem === 'unreadable') {
      throw new BadRequestException(`The file is not a valid ${type} image`);
    }
    if (problem === 'not-square') {
      throw new BadRequestException('The icon must be square');
    }
    if (problem === 'too-small') {
      throw new BadRequestException(
        `The icon must be at least ${MIN_ICON_SIDE} \u00d7 ${MIN_ICON_SIDE} px`,
      );
    }

    await this.verdicts.manager.transaction(async (manager) => {
      await manager.update(
        Verdict,
        { id },
        { iconData: data, iconMimeType: type, iconUpdatedAt: new Date() },
      );
      await this.audit.record(
        {
          by,
          action: 'verdict.icon_changed',
          entityType: ENTITY,
          entityId: id,
          changes: { type, bytes: data.length },
        },
        manager,
      );
    });
    return this.get(id);
  }

  async removeIcon(id: string, by: Caller): Promise<VerdictView> {
    const verdict = await this.getEntity(id);
    if (!verdict.iconUpdatedAt) return this.get(id);
    await this.verdicts.manager.transaction(async (manager) => {
      await manager.update(
        Verdict,
        { id },
        { iconData: null, iconMimeType: null, iconUpdatedAt: null },
      );
      await this.audit.record(
        {
          by,
          action: 'verdict.icon_removed',
          entityType: ENTITY,
          entityId: id,
          changes: { type: verdict.iconMimeType },
        },
        manager,
      );
    });
    return this.get(id);
  }

  /** The icon image, for the public route that serves it. */
  async getIcon(id: string): Promise<VerdictIcon> {
    const verdict = await this.verdicts
      .createQueryBuilder('verdict')
      .addSelect('verdict.iconData')
      .where('verdict.id = :id', { id })
      .getOne();
    if (!verdict?.iconData || !verdict.iconMimeType) {
      throw new NotFoundException('This verdict has no icon');
    }
    return {
      data: verdict.iconData,
      mimeType: verdict.iconMimeType,
      updatedAt: verdict.iconUpdatedAt,
    };
  }

  /** Puts the verdicts in the given order, which must list every verdict once. */
  async reorder(ids: string[], by: Caller): Promise<VerdictView[]> {
    const current = await this.verdicts.find({ order: { position: 'ASC' } });
    const plan = planReorder(
      current.map((verdict) => verdict.id),
      ids,
    );
    if (plan) {
      await this.verdicts.manager.transaction(async (manager) => {
        for (const { id, position } of plan) {
          await manager.update(Verdict, { id }, { position });
        }
        await this.audit.record(
          {
            by,
            action: 'verdict.reordered',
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

  /** Refused while a story carries this verdict. */
  async remove(id: string, by: Caller): Promise<boolean> {
    const verdict = await this.getEntity(id);
    // A saved filter keeps the id of its verdict, and would show nothing without it
    const folders = await this.savedFilters.namesUsing('verdict', id);
    if (folders.length) {
      throw new ConflictException(
        `Saved filters use this verdict (${folders.join(', ')}). Delete them first`,
      );
    }
    const own = await this.translations.ownTexts(ENTITY, id);

    try {
      await this.verdicts.manager.transaction(async (manager) => {
        await this.translations.removeAll(ENTITY, id, manager);
        await manager.delete(Verdict, { id });
        // Close the gap in the numbering
        await manager.query(
          `UPDATE "verdicts" v SET "position" = r.n
           FROM (SELECT "id", row_number() OVER (ORDER BY "position", "createdAt") AS n FROM "verdicts") r
           WHERE v."id" = r."id" AND v."position" <> r.n`,
        );
        await this.audit.record(
          {
            by,
            action: 'verdict.deleted',
            entityType: ENTITY,
            entityId: id,
            changes: {
              name: own['en']?.['name'] ?? null,
              hadIcon: !!verdict.iconUpdatedAt,
              colour: verdict.colour,
            },
          },
          manager,
        );
      });
    } catch (error) {
      // A story that carries this verdict holds a foreign key to it
      // (23001 is the code for ON DELETE RESTRICT, 23503 for the other foreign key refusals)
      const code = (error as { driverError?: { code?: string } })?.driverError
        ?.code;
      if (code === '23001' || code === '23503') {
        throw new ConflictException(
          'Stories use this verdict. Give them another verdict first',
        );
      }
      throw error;
    }
    return true;
  }

  private async getEntity(id: string): Promise<Verdict> {
    const verdict = await this.verdicts.findOne({ where: { id } });
    if (!verdict) throw new NotFoundException('Verdict not found');
    return verdict;
  }

  private async view(
    verdicts: Verdict[],
    languageCode?: string,
  ): Promise<VerdictView[]> {
    const ids = verdicts.map((verdict) => verdict.id);
    const [resolved, perLanguage] = await Promise.all([
      this.translations.resolve(ENTITY, ids, languageCode),
      this.translations.forAdmin(ENTITY, ids, FIELDS),
    ]);
    return verdicts.map((verdict) => ({
      verdict,
      iconUrl: verdict.iconUpdatedAt
        ? `/verdicts/${verdict.id}/icon?v=${verdict.iconUpdatedAt.getTime()}`
        : null,
      name: resolved.get(verdict.id).name ?? '',
      description: resolved.get(verdict.id).description ?? '',
      translations: perLanguage.get(verdict.id) ?? [],
    }));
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
}
