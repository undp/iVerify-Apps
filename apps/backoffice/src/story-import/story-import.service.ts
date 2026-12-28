import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, QueryFailedError, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { CategoriesService } from '../categories/categories.service';
import { Caller } from '../common/caller';
import { IdCountersService } from '../common/id-counters.service';
import { AppConfig } from '../config/configuration';
import { Story, STORY_STATUSES } from '@iverify/backoffice-db';
import {
  cleanTags,
  formatStoryId,
  STORY_LIMITS,
} from '../stories/stories.service';
import { UsersService } from '../users/users.service';
import { MediaService } from '../media/media.service';
import { VerdictsService } from '../verdicts/verdicts.service';
import type { ImportStoryInput } from './story-import.types';

export enum StoryImportOutcome {
  CREATED = 'created',
  WOULD_CREATE = 'would_create',
  DUPLICATE = 'duplicate',
  FAILED = 'failed',
}

export interface StoryImportResult {
  checkId: number;
  outcome: StoryImportOutcome;
  storyId: string | null;
  message: string | null;
  warnings: string[];
}

/** What the check says about one story: the result of a dry run, and the names that found no match. */
export interface StoryCheckResult extends StoryImportResult {
  unmatchedVerdict: string | null;
  unmatchedCategory: string | null;
}

/** Statuses from which the story has been through the writing step, so it counts as submitted. */
const SUBMITTED_STATUSES = new Set([
  'ready_for_review',
  'final_approval',
  'published',
  'unpublished',
]);

const UNIQUE_VIOLATION = '23505';
/** Pictures fetched at the same moment: enough to be quick, few enough to be polite to the site they come from */
const PICTURES_AT_ONCE = 4;

const sameName = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Brings stories over from Meedan Check. The caller (a script, not a person at a screen) sends the
 * stories it read from Meedan; this decides, story by story, whether each can be added, and never
 * adds one twice: a story is identified by the check ID Meedan gave it, which is checked here and
 * guarded by a unique index, so running the same import again, or two at once, adds nothing new.
 */
@Injectable()
export class StoryImportService {
  private readonly logger = new Logger(StoryImportService.name);

  constructor(
    @InjectRepository(Story) private readonly stories: Repository<Story>,
    private readonly verdicts: VerdictsService,
    private readonly categories: CategoriesService,
    private readonly users: UsersService,
    private readonly media: MediaService,
    private readonly counters: IdCountersService,
    private readonly audit: AuditService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  /** Results come back in the order the stories were sent. */
  async import(
    items: ImportStoryInput[],
    dryRun: boolean,
    by: Caller,
    importImages = false,
  ): Promise<StoryImportResult[]> {
    const { results, fresh, lookups } = await this.prepare(items);

    const ids = new Map<number, string>(); // the database ID of each story just added, by position

    // 4. Oldest first, so that the numbers within a year follow the order the items were created
    fresh.sort(
      (a, b) => items[a].createdAt.getTime() - items[b].createdAt.getTime(),
    );
    for (const index of fresh) {
      const item = items[index];
      const result = results[index];
      const resolved = this.resolve(item, lookups);
      result.warnings = resolved.warnings;
      if (dryRun) {
        result.outcome = StoryImportOutcome.WOULD_CREATE;
        continue;
      }
      try {
        const created = await this.create(item, resolved, by);
        result.storyId = created.storyId;
        ids.set(index, created.id);
        result.outcome = StoryImportOutcome.CREATED;
      } catch (error) {
        if (isUniqueViolation(error)) {
          // Another request added it between the check and the insert
          result.outcome = StoryImportOutcome.DUPLICATE;
          result.message = 'A story with this check ID is already here';
        } else {
          this.logger.warn(
            `Check ID ${item.checkId} was not imported: ${(error as Error).message}`,
          );
          result.message = `Could not be saved: ${(error as Error).message}`;
        }
      }
    }
    if (importImages) {
      await this.bringPictures(items, results, fresh, ids, dryRun, by);
    }
    return results;
  }

  /**
   * What can be said about the stories before anything is written: which cannot be imported, which are already
   * here, and what the others would be matched with. Shared by the import and by the check.
   */
  private async prepare(items: ImportStoryInput[]) {
    const results: StoryImportResult[] = items.map((item) => ({
      checkId: item.checkId,
      outcome: StoryImportOutcome.FAILED,
      storyId: null,
      message: null,
      warnings: [],
    }));

    // 1. What cannot be imported at all, and a check ID repeated inside the request
    const seen = new Set<number>();
    const candidates: number[] = [];
    items.forEach((item, index) => {
      const problem = this.problemWith(item);
      if (problem) {
        results[index].message = problem;
      } else if (seen.has(item.checkId)) {
        results[index].outcome = StoryImportOutcome.DUPLICATE;
        results[index].message = 'The check ID is repeated in this request';
      } else {
        seen.add(item.checkId);
        candidates.push(index);
      }
    });

    // 2. The check ID verification: what is already here is left alone
    const existing = await this.stories.find({
      where: { checkId: In(candidates.map((i) => items[i].checkId)) },
      select: { id: true, checkId: true, storyId: true },
    });
    const known = new Map(existing.map((story) => [story.checkId, story]));
    const fresh: number[] = [];
    for (const index of candidates) {
      const story = known.get(items[index].checkId);
      if (story) {
        results[index].outcome = StoryImportOutcome.DUPLICATE;
        results[index].storyId = story.storyId;
        results[index].message = 'A story with this check ID is already here';
      } else {
        fresh.push(index);
      }
    }

    // 3. Things to match by name, looked up once for the whole request
    const lookups = await this.lookups(fresh.map((i) => items[i]));
    return { results, fresh, lookups };
  }

  /**
   * A dry run that says more than `import` does and writes nothing, not even in the audit log: for each story
   * whether it would be added, is already here or cannot be imported, and which verdict and category names have
   * no match here.
   */
  async check(items: ImportStoryInput[]): Promise<StoryCheckResult[]> {
    const { results, fresh, lookups } = await this.prepare(items);
    const checks: StoryCheckResult[] = results.map((result) => ({
      ...result,
      unmatchedVerdict: null,
      unmatchedCategory: null,
    }));
    for (const index of fresh) {
      const resolved = this.resolve(items[index], lookups);
      checks[index].outcome = StoryImportOutcome.WOULD_CREATE;
      checks[index].warnings = resolved.warnings;
      checks[index].unmatchedVerdict = resolved.unmatchedVerdict;
      checks[index].unmatchedCategory = resolved.unmatchedCategory;
    }
    return checks;
  }

  /** The pictures of the stories that were just added (or would be), a few at a time. */
  private async bringPictures(
    items: ImportStoryInput[],
    results: StoryImportResult[],
    indexes: number[],
    ids: Map<number, string>,
    dryRun: boolean,
    by: Caller,
  ): Promise<void> {
    const wanted = indexes.filter(
      (index) =>
        items[index].imageUrl?.trim() &&
        results[index].outcome !== StoryImportOutcome.FAILED,
    );
    for (let at = 0; at < wanted.length; at += PICTURES_AT_ONCE) {
      await Promise.all(
        wanted.slice(at, at + PICTURES_AT_ONCE).map(async (index) => {
          const result = results[index];
          const warning = await this.media.importStoryPicture(
            // A dry run has no story yet; the Story ID is only used to name the file
            { id: ids.get(index) ?? '', storyId: result.storyId ?? '' },
            (items[index].imageUrl as string).trim(),
            by,
            !dryRun,
          );
          if (warning) result.warnings.push(warning);
        }),
      );
    }
  }

  // ---------------------------------------------------------------- checks

  /** Why a story cannot be imported, or null. */
  private problemWith(item: ImportStoryInput): string | null {
    if (!Number.isInteger(item.checkId) || item.checkId < 1) {
      return 'The check ID must be a positive whole number';
    }
    if (!(item.createdAt instanceof Date) || isNaN(item.createdAt.getTime())) {
      return 'The creation date is not a date';
    }
    const title = item.title?.trim();
    if (!title) return 'The title is empty';
    if (title.length > STORY_LIMITS.title) {
      return `The title is ${title.length} characters, the most allowed is ${STORY_LIMITS.title}`;
    }
    if (!(STORY_STATUSES as readonly string[]).includes(item.status)) {
      return `The status "${item.status}" is not one of ${STORY_STATUSES.join(', ')}`;
    }
    for (const field of [
      'description',
      'claim',
      'subtitle',
      'ratingJustification',
      'evidenceAndReferences',
    ] as const) {
      const value = item[field];
      if (value && value.trim().length > STORY_LIMITS.text) {
        return `The ${field} is ${value.trim().length} characters, the most allowed is ${STORY_LIMITS.text}`;
      }
    }
    return null;
  }

  private async lookups(items: ImportStoryInput[]) {
    const { language } = this.config.get('publishing', { infer: true });
    const wants = (pick: (i: ImportStoryInput) => string | undefined) =>
      items.some((item) => pick(item)?.trim());
    const [verdicts, categories, assignees] = await Promise.all([
      wants((i) => i.verdict)
        ? Promise.all([
            this.verdicts.list('en'),
            language === 'en'
              ? Promise.resolve([])
              : this.verdicts.list(language),
          ])
        : Promise.resolve([[], []]),
      wants((i) => i.category)
        ? Promise.all([
            this.categories.list('en'),
            language === 'en'
              ? Promise.resolve([])
              : this.categories.list(language),
          ])
        : Promise.resolve([[], []]),
      this.assigneesFor(items),
    ]);
    // A name in English or in the language of the site finds the same record
    const index = <T extends { name: string }>(
      lists: T[][],
      idOf: (item: T) => string,
    ) => lists.flat().map((item) => ({ name: item.name, id: idOf(item) }));
    return {
      verdicts: index(verdicts, (v) => v.verdict.id),
      categories: index(categories, (c) => c.category.id),
      assignees,
    };
  }

  private async assigneesFor(items: ImportStoryInput[]) {
    const emails = [
      ...new Set(
        items
          .map((item) => item.assigneeEmail?.trim().toLowerCase())
          .filter((email): email is string => !!email),
      ),
    ];
    const found = new Map<string, string>();
    for (const email of emails) {
      const user = await this.users.findByEmail(email);
      if (user) found.set(email, user.id);
    }
    return found;
  }

  private resolve(
    item: ImportStoryInput,
    lookups: Awaited<ReturnType<StoryImportService['lookups']>>,
  ) {
    const warnings: string[] = [];
    const named = (
      what: string,
      name: string | undefined,
      list: { name: string; id: string }[],
    ): string | null => {
      if (!name?.trim()) return null;
      const match = list.find((entry) => sameName(entry.name, name));
      if (!match) warnings.push(`No ${what} called "${name.trim()}"`);
      return match?.id ?? null;
    };
    const verdictId = named('verdict', item.verdict, lookups.verdicts);
    const categoryId = named('category', item.category, lookups.categories);
    const unmatchedVerdict =
      item.verdict?.trim() && !verdictId ? item.verdict.trim() : null;
    const unmatchedCategory =
      item.category?.trim() && !categoryId ? item.category.trim() : null;

    let assigneeId: string | null = null;
    const email = item.assigneeEmail?.trim().toLowerCase();
    if (email) {
      assigneeId = lookups.assignees.get(email) ?? null;
      if (!assigneeId) warnings.push(`No user with the email ${email}`);
    }

    const tags = cleanTags(item.tags ?? []);
    const kept = tags
      .filter((tag) => tag.length <= STORY_LIMITS.tag)
      .slice(0, STORY_LIMITS.tags);
    if (kept.length < tags.length) {
      warnings.push(
        `${tags.length - kept.length} tag(s) were left out (too long, or more than ${STORY_LIMITS.tags})`,
      );
    }
    if (
      item.status === 'in_progress' ||
      item.status === 'ready_for_review' ||
      item.status === 'final_approval'
    ) {
      if (!assigneeId) warnings.push('The story is not assigned to anyone');
    }
    return {
      verdictId,
      categoryId,
      assigneeId,
      tags: kept,
      warnings,
      unmatchedVerdict,
      unmatchedCategory,
    };
  }

  // ---------------------------------------------------------------- writing

  private create(
    item: ImportStoryInput,
    resolved: ReturnType<StoryImportService['resolve']>,
    by: Caller,
  ): Promise<{ id: string; storyId: string }> {
    const text = (value?: string) => value?.trim() ?? '';
    return this.stories.manager.transaction(async (manager) => {
      const year = item.createdAt.getUTCFullYear();
      const number = await this.counters.next(`story-${year}`, manager);
      const storyId = formatStoryId(year, number);
      const story = await manager.save(
        manager.create(Story, {
          storyId,
          checkId: item.checkId,
          title: item.title.trim(),
          description: text(item.description),
          claim: text(item.claim),
          subtitle: text(item.subtitle),
          ratingJustification: text(item.ratingJustification),
          evidenceAndReferences: text(item.evidenceAndReferences),
          tags: resolved.tags,
          status: item.status,
          verdictId: resolved.verdictId,
          categoryId: resolved.categoryId,
          assigneeId: resolved.assigneeId,
          submittedAt: SUBMITTED_STATUSES.has(item.status)
            ? item.createdAt
            : null,
          createdAt: item.createdAt,
          updatedAt: item.createdAt,
        }),
      );
      await this.audit.record(
        {
          by,
          action: 'story.imported',
          entityType: 'story',
          entityId: story.id,
          changes: {
            storyId,
            status: item.status,
            checkId: item.checkId,
            source: 'meedan',
            sourceStatus: item.sourceStatus ?? null,
            warnings: resolved.warnings,
          },
        },
        manager,
      );
      return { id: story.id, storyId };
    });
  }
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof QueryFailedError &&
    (error as QueryFailedError & { driverError?: { code?: string } })
      .driverError?.code === UNIQUE_VIOLATION
  );
}
