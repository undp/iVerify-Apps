import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/auth-user';
import {
  AuditEvent,
  Intake,
  IntakeChecklistResult,
  Publication,
  Story,
  STORY_FLAGS,
  STORY_STATUSES,
  StoryReviewCheck,
  StoryStatus,
  User,
  mediaAddress,
} from '@iverify/backoffice-db';
import { Caller } from '../common/caller';
import { IdCountersService } from '../common/id-counters.service';
import { isUuid } from '../common/uuid';
import { Page, PageInput, pageWindow } from '../common/paging';
import { CategoriesService } from '../categories/categories.service';
import { CriteriaService } from '../criteria/criteria.service';
import { InboxService, NotificationKind } from '../inbox/inbox.service';
import { IntakeService } from '../intake/intake.service';
import { ObjectStorage } from '../storage/object-storage';
import {
  cleanEvidence,
  evidenceFileKey,
  evidenceFileLimit,
  evidenceMimeType,
  EvidenceInput,
  evidenceHtml,
  evidenceOf,
  looksLikePdf,
} from './evidence';
import { inspectImage } from '../media/image-info';
import {
  TEXT_IMAGE_ID,
  TEXT_IMAGE_MAX_BYTES,
  textImageAddress,
  textImageKey,
} from './text-images';
import { UsersService } from '../users/users.service';
import { VerdictsService } from '../verdicts/verdicts.service';
import {
  canMoveBack,
  checklistsClearedBy,
  missingReportFields,
  missingResearchFields,
  PERMISSION_TO_MOVE_BACK_FROM,
  statusLabel,
} from './story-workflow';
import {
  historyOf,
  lastRemarkOf,
  researchSavedAtOf,
  reviewStartedOf,
  submitterNoticeOf,
  type SubmitterNotice,
  toHistoryEntry,
  verdictSetByOf,
  StoryHistoryEntry,
  StoryRemark,
} from './story-history';

export const STORY_LIMITS = {
  title: 300,
  text: 50000,
  altText: 300,
  tag: 50,
  tags: 20,
  reason: 1000,
};
const STORY_ID_PATTERN = /^STORY-\d{4}-\d{3,}$/i;
const MAX_ATTACHED_INTAKES = 50;

/**
 * STORY-2026-001: the year and the number counted within it, at least three digits. The digits only
 * set a minimum width, so there is no limit: the thousandth story of a year is STORY-2026-1000.
 */
export const formatStoryId = (year: number, number: number): string =>
  `STORY-${year}-${String(number).padStart(3, '0')}`;

/** A checklist tick sent by the user. */
export interface ChecklistTick {
  criterionId: string;
  checked: boolean;
}

export interface AdmitInput {
  title: string;
  /** The claim text, editable when admitting; the intake's own text when left out */
  description?: string | null;
  checklist?: ChecklistTick[] | null;
  /**
   * Other new intakes to admit into the same story, picked by the supervisor from the suggestions
   * (intakes that sent the same link). Nothing is attached unless it is listed here.
   */
  additionalIntakeIds?: string[] | null;
}

export interface StoryChanges {
  title?: string;
  description?: string;
  methodology?: string;
  researchNotes?: string;
  imageAltText?: string;
  claim?: string;
  subtitle?: string;
  ratingJustification?: string;
  evidenceAndReferences?: string;
  /** The references one by one; replaces the list, and the evidence text is written from it */
  evidence?: EvidenceInput[];
  tags?: string[];
  /** Null takes the category off */
  categoryId?: string | null;
  /** The verdict the fact-checker proposes; null takes it off */
  proposedVerdictId?: string | null;
  /** The version the user was looking at; the change is refused if someone has saved since */
  baseVersion?: number;
}

/** Whether the person may see stories that are not assigned to them. */
const canSeeAll = (user: AuthUser): boolean =>
  user.permissions.includes('story.view_all');

/** A story that is not assigned to the person is not there for them, unless they may see them all. */
function assertReach(story: Story, user: AuthUser): void {
  if (!canSeeAll(user) && story.assigneeId !== user.id) {
    throw new NotFoundException('Story not found');
  }
}

/** Whether the story is flagged as Sensitive. */
const isSensitive = (story: Pick<Story, 'flags'>): boolean =>
  story.flags.includes('sensitive');

/**
 * A story flagged as Sensitive is handled at every step after the intake only by people who hold `story.handle_sensitive`,
 * besides the permission the step itself needs (fact-check to write it, review to review it, publish to publish it, and so
 * on). Everyone who may see it still can.
 */
function assertMayHandle(story: Story, user: AuthUser): void {
  if (
    isSensitive(story) &&
    !user.permissions.includes('story.handle_sensitive')
  ) {
    throw new ForbiddenException(
      `${story.storyId} is flagged as Sensitive. Only people who may handle sensitive stories can work on or review it`,
    );
  }
}

export interface StoryFilter {
  status?: StoryStatus;
  assigneeId?: string;
  verdictId?: string;
  categoryId?: string;
  /** Stories carrying this flag (sensitive, manipulation) */
  flag?: string;
  /** Stories made from an intake of this channel (the tipline it came through: website, radio, whatsapp, ...) */
  channel?: string;
  tag?: string;
  /** Matches the Story ID, title, claim and tags */
  search?: string;
  /** Archived Stories (the trash) when true; the live list otherwise */
  archived?: boolean;
  /** Created within this period (inclusive) */
  from?: Date;
  to?: Date;
  /** Most recently changed first, instead of newest first */
  updatedFirst?: boolean;
}

export interface ChecklistLine {
  text: string;
  checked: boolean;
}

/** A story with what the pages around it show. */
export interface StoryView {
  story: Story;
  assignee: { id: string; name: string } | null;
  intakes: Intake[];
  intakeChecklist: ChecklistLine[];
  reviewChecklist: ChecklistLine[];
  finalChecklist: ChecklistLine[];
  /** Only filled in when one story is asked for, not in lists */
  lastRemark: StoryRemark | null;
  /** When the Research step was last saved; only filled in when one story is asked for */
  researchSavedAt: Date | null;
  /** Who set the verdict the story has; only filled in when one story is asked for */
  verdictSetBy: string | null;
  /** Whether the editor has started the review of the report as last submitted; only filled in for one story */
  reviewStarted: boolean;
  /** What came of emailing the senders when the story was published; only filled in for one story */
  submitterNotice: SubmitterNotice | null;
}

export interface StoryCounts {
  byStatus: Record<StoryStatus, number>;
  archived: number;
}

const TEXT_FIELDS = [
  'description',
  'methodology',
  'researchNotes',
  'imageAltText',
  'claim',
  'subtitle',
  'ratingJustification',
  'evidenceAndReferences',
] as const;

/** Lower case, trimmed, no empty tags and no repeats. */
export function cleanTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const tag of tags) {
    const value = tag.trim().toLowerCase();
    if (value && !seen.has(value)) {
      seen.add(value);
      result.push(value);
    }
  }
  return result;
}

/** The reference a file was being added to was taken off the story while the file uploaded. */
class ReferenceRemoved extends NotFoundException {
  constructor() {
    super('The reference was removed while the file was being added');
  }
}

@Injectable()
export class StoriesService {
  constructor(
    @InjectRepository(Story) private readonly stories: Repository<Story>,
    private readonly intakes: IntakeService,
    private readonly criteria: CriteriaService,
    private readonly verdicts: VerdictsService,
    private readonly categories: CategoriesService,
    private readonly users: UsersService,
    private readonly counters: IdCountersService,
    private readonly audit: AuditService,
    private readonly storage: ObjectStorage,
    private readonly inbox: InboxService,
  ) {}

  /**
   * Admits a new intake for fact-checking: creates the story (Pending) from it, takes in the other
   * intakes the supervisor picked from the suggestions, and keeps which checklist items were ticked.
   * Every required item of the intake checklist has to be ticked (the API insists, not only the screen). The optional
   * ones that are ticked give the new story their flags.
   */
  async admit(
    idOrIntakeId: string,
    input: AdmitInput,
    by: Caller,
  ): Promise<StoryView> {
    const intake = await this.intakes.get(idOrIntakeId);
    this.assertNew(intake);
    const title = this.cleanTitle(input.title);
    const description = this.cleanText(
      input.description ?? intake.description,
      'description',
    );

    const extras: Intake[] = [];
    const wanted = [...new Set(input.additionalIntakeIds ?? [])];
    if (wanted.length > MAX_ATTACHED_INTAKES) {
      throw new BadRequestException(
        `At most ${MAX_ATTACHED_INTAKES} more intakes can be attached to a story`,
      );
    }
    for (const id of wanted) {
      const other = await this.intakes.get(id);
      if (other.id === intake.id || extras.some((e) => e.id === other.id)) {
        continue;
      }
      this.assertNew(other);
      extras.push(other);
    }

    const {
      lines: checklist,
      missing,
      flags,
    } = await this.intakeChecklist(input.checklist ?? []);
    if (missing) {
      throw new BadRequestException(
        `Tick every required item of the intake checklist before admitting (${missing} left)`,
      );
    }
    const ticked = `${checklist.filter((l) => l.checked).length} of ${checklist.length} ticked`;

    const storyId = await this.stories.manager.transaction(async (manager) => {
      const year = new Date().getUTCFullYear();
      const number = await this.counters.next(`story-${year}`, manager);
      const story = await manager.save(
        manager.create(Story, {
          storyId: formatStoryId(year, number),
          title,
          description,
          status: 'pending',
          flags,
        }),
      );

      await this.intakes.admitInto([intake, ...extras], story.id, by, manager);
      await manager.insert(
        IntakeChecklistResult,
        checklist.map((line) => ({ intakeId: intake.id, ...line })),
      );

      await this.audit.record(
        {
          by,
          action: 'story.admitted',
          entityType: 'story',
          entityId: story.id,
          changes: {
            storyId: story.storyId,
            title,
            intake: intake.intakeId,
            attachedIntakes: extras.map((e) => e.intakeId),
            checklist: ticked,
            ...(flags.length ? { flags } : {}),
          },
        },
        manager,
      );
      for (const admitted of [intake, ...extras]) {
        await this.audit.record(
          {
            by,
            action: 'intake.admitted',
            entityType: 'intake',
            entityId: admitted.id,
            changes: { intakeId: admitted.intakeId, story: story.storyId },
          },
          manager,
        );
      }
      return story.id;
    });
    const admitted = await this.get(storyId);
    // A sensitive story is for the people who may review it: they are told as soon as it is admitted
    if (isSensitive(admitted.story)) {
      await this.tell(
        'story_sensitive',
        admitted.story,
        this.peopleWith(['story.review', 'story.handle_sensitive'], by.user.id),
        by,
      );
    }
    return admitted;
  }

  /** The live list, newest first, or the Archived Stories when `archived` is set. */
  async list(
    filter: StoryFilter = {},
    page?: PageInput,
    user?: AuthUser,
  ): Promise<Page<StoryView>> {
    // Without story.view_all only the stories assigned to the person are theirs to see
    if (user && !canSeeAll(user)) filter = { ...filter, assigneeId: user.id };
    const query = this.stories.createQueryBuilder('story');
    query.where(
      filter.archived
        ? 'story.archivedAt IS NOT NULL'
        : 'story.archivedAt IS NULL',
    );
    if (filter.status) {
      // A story taken off the website waits for its final approval again, so it is listed under that status
      query.andWhere(
        filter.status === 'final_approval'
          ? 'story.status IN (:...statuses)'
          : 'story.status = :status',
        filter.status === 'final_approval'
          ? { statuses: ['final_approval', 'unpublished'] }
          : { status: filter.status },
      );
    }
    if (filter.assigneeId) {
      query.andWhere('story.assigneeId = :assigneeId', {
        assigneeId: filter.assigneeId,
      });
    }
    if (filter.flag) {
      query.andWhere(':flag = ANY(story.flags)', { flag: filter.flag });
    }
    if (filter.verdictId) {
      query.andWhere('story.verdictId = :verdictId', {
        verdictId: filter.verdictId,
      });
    }
    if (filter.categoryId) {
      query.andWhere('story.categoryId = :categoryId', {
        categoryId: filter.categoryId,
      });
    }
    if (filter.channel?.trim()) {
      query.andWhere(
        'EXISTS (SELECT 1 FROM intakes i WHERE i."storyId" = story.id AND i.channel = :channel)',
        { channel: filter.channel.trim().toLowerCase() },
      );
    }
    // The period is when the story was made, except among the published ones, where it is when it went
    // on the website (a story made last month and published today belongs to "published this week")
    const byPublication = filter.status === 'published';
    if (filter.from) {
      query.andWhere(
        byPublication
          ? 'EXISTS (SELECT 1 FROM publications pub WHERE pub."storyId" = story.id AND pub."publishedAt" >= :from)'
          : 'story.createdAt >= :from',
        { from: filter.from },
      );
    }
    if (filter.to) {
      query.andWhere(
        byPublication
          ? 'EXISTS (SELECT 1 FROM publications pub WHERE pub."storyId" = story.id AND pub."publishedAt" <= :to)'
          : 'story.createdAt <= :to',
        { to: filter.to },
      );
    }
    if (filter.tag) {
      query.andWhere(':tag = ANY(story.tags)', {
        tag: filter.tag.trim().toLowerCase(),
      });
    }
    const search = filter.search?.trim();
    if (search) {
      query.andWhere(
        `(story.storyId ILIKE :search OR story.title ILIKE :search OR story.claim ILIKE :search OR array_to_string(story.tags, ' ') ILIKE :search)`,
        { search: `%${search.replace(/[\\%_]/g, '\\$&')}%` },
      );
    }

    const window = pageWindow(page);
    const [stories, total] = await query
      .orderBy(
        filter.updatedFirst ? 'story.updatedAt' : 'story.createdAt',
        'DESC',
      )
      .addOrderBy('story.id', 'ASC')
      .take(window.take)
      .skip(window.skip)
      .getManyAndCount();
    return { items: await this.views(stories, false), total };
  }

  /** How many live stories have each status, and how many are archived. */
  async counts(
    user?: AuthUser,
    period?: { from?: Date; to?: Date },
  ): Promise<StoryCounts> {
    const query = this.stories.createQueryBuilder('story');
    if (user && !canSeeAll(user)) {
      query.where('story.assigneeId = :userId', { userId: user.id });
    }
    const rows: { status: string; archived: boolean; count: string }[] =
      await query
        .select('story.status', 'status')
        .addSelect('story.archivedAt IS NOT NULL', 'archived')
        .addSelect('COUNT(*)', 'count')
        .groupBy('story.status')
        .addGroupBy('story.archivedAt IS NOT NULL')
        .getRawMany();

    const byStatus = Object.fromEntries(
      STORY_STATUSES.map((status) => [status, 0]),
    ) as Record<StoryStatus, number>;
    let archived = 0;
    for (const row of rows) {
      if (row.archived) archived += Number(row.count);
      else byStatus[row.status as StoryStatus] += Number(row.count);
    }
    if (period?.from || period?.to) {
      // Only the published ones are counted over a period: how many went on the website within it
      const published = this.stories
        .createQueryBuilder('story')
        .innerJoin(Publication, 'publication', 'publication.storyId = story.id')
        .where("story.status = 'published'")
        .andWhere('story.archivedAt IS NULL');
      if (user && !canSeeAll(user)) {
        published.andWhere('story.assigneeId = :userId', { userId: user.id });
      }
      if (period.from) {
        published.andWhere('publication.publishedAt >= :from', {
          from: period.from,
        });
      }
      if (period.to) {
        published.andWhere('publication.publishedAt <= :to', { to: period.to });
      }
      byStatus.published = await published.getCount();
    }
    return { byStatus, archived };
  }

  /** The tags in use on live stories with how many stories carry each, most used first: what the tag field suggests. */
  async tagCounts(user?: AuthUser): Promise<{ tag: string; count: number }[]> {
    const own = user && !canSeeAll(user);
    const rows: { tag: string; count: string }[] = await this.stories.query(
      `SELECT tag, COUNT(*) AS count FROM stories, unnest(stories.tags) AS tag
       WHERE stories."archivedAt" IS NULL ${own ? 'AND stories."assigneeId" = $1' : ''}
       GROUP BY tag ORDER BY COUNT(*) DESC, tag LIMIT 200`,
      own ? [user.id] : [],
    );
    return rows.map((row) => ({ tag: row.tag, count: Number(row.count) }));
  }

  /** By its database ID or its Story ID (STORY-2026-031). */
  async get(idOrStoryId: string, user?: AuthUser): Promise<StoryView> {
    const story = await this.getEntity(idOrStoryId);
    if (user) assertReach(story, user);
    return (await this.views([story], true))[0];
  }

  /**
   * Users who can be given a story: active, and allowed to work on stories. For a sensitive story, only those who may also
   * handle sensitive stories.
   */
  async assignableUsers(sensitive = false): Promise<User[]> {
    const users = await this.users.findAll();
    return users.filter(
      (user) =>
        user.isActive &&
        user.role.permissions.includes('story.edit') &&
        (!sensitive ||
          user.role.permissions.includes('story.handle_sensitive')),
    );
  }

  /** Gives the story to a user. A Pending story becomes In Progress. */
  async assign(id: string, userId: string, by: Caller): Promise<StoryView> {
    const story = await this.getEntity(id);
    this.assertWorkable(story);

    const user = isUuid(userId) ? await this.users.findById(userId) : null;
    if (!user) throw new NotFoundException('User not found');
    if (!user.isActive) {
      throw new BadRequestException(`${user.name} is not an active user`);
    }
    if (!user.role.permissions.includes('story.edit')) {
      throw new BadRequestException(
        `${user.name} cannot work on stories with the ${user.role.name} role`,
      );
    }
    if (
      isSensitive(story) &&
      !user.role.permissions.includes('story.handle_sensitive')
    ) {
      throw new BadRequestException(
        `${story.storyId} is flagged as Sensitive, and ${user.name} cannot handle sensitive stories with the ${user.role.name} role`,
      );
    }
    if (story.assigneeId === user.id) return this.get(story.id);

    const previous = story.assigneeId
      ? ((await this.users.findById(story.assigneeId))?.name ?? null)
      : null;
    const status = story.status === 'pending' ? 'in_progress' : story.status;

    await this.stories.manager.transaction(async (manager) => {
      // The status written is the one read above: only while the story is still in it, so a report withdrawn or moved at
      // this moment is not put back
      await this.change(
        manager,
        story,
        { assigneeId: user.id, status },
        { fromStatus: story.status as StoryStatus },
      );
      await this.audit.record(
        {
          by,
          action: 'story.assigned',
          entityType: 'story',
          entityId: story.id,
          changes: {
            storyId: story.storyId,
            assignee: [previous, user.name],
            status:
              status !== story.status ? [story.status, status] : story.status,
          },
        },
        manager,
      );
    });
    await this.tell(
      'story_assigned',
      story,
      user.id === by.user.id ? [] : [user.id],
      by,
    );
    return this.get(story.id);
  }

  /** Changes the title, the research notes, the report fields or the tags. Only what is sent changes. */
  async update(
    id: string,
    changes: StoryChanges,
    by: Caller,
  ): Promise<StoryView> {
    const story = await this.getEntity(id);
    assertReach(story, by.user);
    assertMayHandle(story, by.user);
    this.assertEditable(story);

    const data: Partial<Story> = {};
    const changed: Record<string, unknown> = {};
    const changedFields: string[] = [];

    if (changes.title !== undefined) {
      const title = this.cleanTitle(changes.title);
      if (title !== story.title) {
        data.title = title;
        changed.title = [story.title, title];
      }
    }
    // The references are kept one by one; when they are sent the evidence text is written from them
    let removedFiles: string[] = [];
    if (changes.evidence !== undefined) {
      const before = evidenceOf(story);
      const items = cleanEvidence(changes.evidence, before);
      if (!isDeepStrictEqual(items, before)) {
        data.evidenceItems = items;
        data.evidenceAndReferences = evidenceHtml(items);
        changedFields.push('evidenceAndReferences');
        removedFiles = before
          .filter((old) => old.file && !items.some((now) => now.id === old.id))
          .map((old) => evidenceFileKey(story.storyId, old.id));
      }
    }
    for (const field of TEXT_FIELDS) {
      if (field === 'evidenceAndReferences' && changes.evidence !== undefined) {
        continue;
      }
      const raw = changes[field];
      if (raw === undefined) continue;
      const value = this.cleanText(raw, field);
      if (value !== story[field]) {
        data[field] = value;
        changedFields.push(field);
      }
    }
    // The texts can be long, so the log says which were changed, not what they were
    if (changedFields.length) changed.fields = changedFields;
    if (changes.tags !== undefined) {
      const tags = this.cleanTagList(changes.tags);
      if (tags.join('\u0000') !== story.tags.join('\u0000')) {
        data.tags = tags;
        changed.tags = [story.tags, tags];
      }
    }
    if (changes.categoryId !== undefined) {
      const category = changes.categoryId
        ? await this.categories.get(changes.categoryId)
        : null;
      const categoryId = category?.category.id ?? null;
      if (categoryId !== story.categoryId) {
        const before = story.categoryId
          ? (await this.categories.get(story.categoryId)).name
          : null;
        data.categoryId = categoryId;
        changed.category = [before, category?.name ?? null];
      }
    }
    if (changes.proposedVerdictId !== undefined) {
      const proposed = changes.proposedVerdictId
        ? await this.verdicts.get(changes.proposedVerdictId)
        : null;
      const proposedVerdictId = proposed?.verdict.id ?? null;
      if (proposedVerdictId !== story.proposedVerdictId) {
        const before = story.proposedVerdictId
          ? (await this.verdicts.get(story.proposedVerdictId)).name
          : null;
        data.proposedVerdictId = proposedVerdictId;
        changed.proposedVerdict = [before, proposed?.name ?? null];
      }
    }
    if (!Object.keys(changed).length) {
      this.assertVersion(story, changes.baseVersion);
      return this.get(story.id);
    }

    await this.stories.manager.transaction(async (manager) => {
      await this.change(manager, story, data, {
        baseVersion: changes.baseVersion,
        statuses: ['pending', 'in_progress'],
        archived: false,
      });
      await this.audit.record(
        {
          by,
          action: 'story.updated',
          entityType: 'story',
          entityId: story.id,
          changes: { storyId: story.storyId, ...changed },
        },
        manager,
      );
    });
    // The files of references that were taken off go with them; a file that cannot be removed is only a leftover
    for (const key of removedFiles) {
      await this.storage.delete(key).catch(() => undefined);
    }
    return this.get(story.id);
  }

  // ------------------------------------------------------------ the files of the claim

  /**
   * Whether a tipline file came with a claim of a story this person may see. Those who research a story need the files of
   * its claim, without being let into the intakes.
   */
  async seesClaimFile(messageId: string, user: AuthUser): Promise<boolean> {
    if (!user.permissions.includes('story.view')) return false;
    const query = this.stories.createQueryBuilder('story').where(
      // The address of an intake's file may say what kind it is after a `?`
      `EXISTS (SELECT 1 FROM intakes i, unnest(i."attachmentUrls") AS file(address)
        WHERE i."storyId" = story.id AND split_part(file.address, '?', 1) = :address)`,
      { address: mediaAddress(messageId) },
    );
    if (!canSeeAll(user)) {
      query.andWhere('story.assigneeId = :assigneeId', { assigneeId: user.id });
    }
    return (await query.getCount()) > 0;
  }

  // ------------------------------------------------------------ pictures in the text

  /**
   * Keeps a picture for the text of a story and answers the address the text is to hold. The story itself is not changed:
   * the picture is part of it once the text with the address is saved. It is named by its content, so adding the same
   * picture again is the same file.
   */
  async addTextImage(
    id: string,
    data: Buffer,
    mimeType: string,
    by: Caller,
  ): Promise<string> {
    const story = await this.getEntity(id);
    assertReach(story, by.user);
    assertMayHandle(story, by.user);
    this.assertEditable(story);
    if (!this.storage.isConfigured()) {
      throw new ServiceUnavailableException(
        'There is no place to keep files yet, so the picture cannot be added',
      );
    }
    const claimed = mimeType.trim().toLowerCase();
    // What the file is, not only what it says it is: this is published
    const info = inspectImage(data);
    if (!info || info.mimeType !== claimed) {
      throw new BadRequestException(
        'The picture must be a PNG, JPEG or WebP image',
      );
    }
    if (data.length > TEXT_IMAGE_MAX_BYTES) {
      throw new BadRequestException(
        `The picture must be at most ${TEXT_IMAGE_MAX_BYTES / (1024 * 1024)} MB`,
      );
    }
    const imageId = createHash('sha256')
      .update(data)
      .digest('hex')
      .slice(0, 32);
    await this.storage.put(
      textImageKey(story.storyId, imageId),
      data,
      info.mimeType,
    );
    await this.audit.record({
      by,
      action: 'story.text_image_added',
      entityType: 'story',
      entityId: story.id,
      changes: {
        storyId: story.storyId,
        type: info.mimeType,
        size: data.length,
      },
    });
    return textImageAddress(story.id, imageId);
  }

  /** A picture of a story's text, for those who may see the story. */
  async textImage(
    id: string,
    imageId: string,
    user: AuthUser,
  ): Promise<{ data: Buffer; mimeType: string }> {
    const story = await this.getEntity(id);
    assertReach(story, user);
    const file =
      TEXT_IMAGE_ID.test(imageId) && this.storage.isConfigured()
        ? await this.storage.get(textImageKey(story.storyId, imageId))
        : null;
    if (!file) throw new NotFoundException('The picture is not found');
    return file;
  }

  // ------------------------------------------------------------ evidence files

  /**
   * Keeps a photo or a video as the file of a reference. The reference has to be saved with the story first, and a
   * new file replaces the old one.
   */
  async attachEvidenceFile(
    id: string,
    referenceId: string,
    file: { data: Buffer; mimeType: string; name: string },
    by: Caller,
  ): Promise<StoryView> {
    const story = await this.getEntity(id);
    assertReach(story, by.user);
    assertMayHandle(story, by.user);
    this.assertEditable(story);
    if (!this.storage.isConfigured()) {
      throw new ServiceUnavailableException(
        'There is no place to keep files yet, so the file cannot be added',
      );
    }
    const items = story.evidenceItems ?? [];
    const item = items.find((candidate) => candidate.id === referenceId);
    if (!item) {
      throw new NotFoundException('Save the reference with the story first');
    }
    const mimeType = evidenceMimeType(file.mimeType);
    const limit = evidenceFileLimit(mimeType);
    if (!limit) {
      throw new BadRequestException(
        'The file must be a photo (JPG, PNG, WebP), a video (MP4, MOV, WebM), a recording (MP3, M4A, OGG, WAV) or a PDF',
      );
    }
    if (file.data.length > limit) {
      throw new BadRequestException(
        `The file must be at most ${Math.round(limit / (1024 * 1024))} MB`,
      );
    }
    if (mimeType === 'application/pdf' && !looksLikePdf(file.data)) {
      throw new BadRequestException('The file is not a PDF');
    }
    const name = file.name.trim().slice(0, 200) || 'file';
    await this.storage.put(
      evidenceFileKey(story.storyId, referenceId),
      file.data,
      mimeType,
    );
    // The upload can take a while: whatever others saved meanwhile (another reference added, a text changed) is kept,
    // because the file is put on the references as they are now
    try {
      await this.saveEvidenceItems(story, by, (fresh) => {
        const current = fresh.evidenceItems ?? [];
        const target = current.find(
          (candidate) => candidate.id === referenceId,
        );
        if (!target) {
          throw new ReferenceRemoved();
        }
        return {
          items: current.map((candidate) =>
            candidate.id === referenceId
              ? {
                  ...candidate,
                  file: {
                    name,
                    mimeType,
                    size: file.data.length,
                    hash: createHash('sha256').update(file.data).digest('hex'),
                  },
                }
              : candidate,
          ),
          event: {
            action: 'story.evidence_file_added',
            changes: {
              reference: target.title,
              size: file.data.length,
            },
          },
        };
      });
    } catch (error) {
      // A reference that is gone leaves the file with nothing to belong to. Only then: another "not found" (the story, or
      // the right to see it) says nothing about the reference, which may still be there with the file it had
      if (error instanceof ReferenceRemoved) {
        await this.storage
          .delete(evidenceFileKey(story.storyId, referenceId))
          .catch(() => undefined);
      }
      throw error;
    }
    return this.get(story.id);
  }

  /**
   * Saves the references of a story with one of them changed. The change is worked out from the story as it is when it
   * is written, and only goes in if nobody has saved in between; if someone has, it is worked out again from what they
   * saved (up to three times), so that nobody's edit is written over. `build` gives the new list and the audit event,
   * or null when there is nothing to change.
   */
  private async saveEvidenceItems(
    from: Story,
    by: Caller,
    build: (story: Story) => {
      items: NonNullable<Story['evidenceItems']>;
      event: { action: string; changes: Record<string, unknown> };
    } | null,
  ): Promise<void> {
    let story = await this.getEntity(from.id);
    for (let attempt = 1; ; attempt++) {
      assertReach(story, by.user);
      assertMayHandle(story, by.user);
      this.assertEditable(story);
      const built = build(story);
      if (!built) return;
      try {
        await this.stories.manager.transaction(async (manager) => {
          await this.change(
            manager,
            story,
            { evidenceItems: built.items },
            { baseVersion: story.version },
          );
          await this.audit.record(
            {
              by,
              action: built.event.action,
              entityType: 'story',
              entityId: story.id,
              changes: { storyId: story.storyId, ...built.event.changes },
            },
            manager,
          );
        });
        return;
      } catch (error) {
        if (!(error instanceof ConflictException) || attempt >= 3) throw error;
        story = await this.getEntity(from.id);
      }
    }
  }

  /** The file of a reference, for those who may see the story. */
  async evidenceFile(
    id: string,
    referenceId: string,
    user: AuthUser,
  ): Promise<{ data: Buffer; mimeType: string; name: string }> {
    const story = await this.getEntity(id);
    assertReach(story, user);
    const item = (story.evidenceItems ?? []).find(
      (candidate) => candidate.id === referenceId,
    );
    if (!item?.file) throw new NotFoundException('File not found');
    const stored = await this.storage.get(
      evidenceFileKey(story.storyId, referenceId),
    );
    if (!stored) throw new NotFoundException('The file is missing');
    return {
      data: stored.data,
      mimeType: stored.mimeType,
      name: item.file.name,
    };
  }

  async removeEvidenceFile(
    id: string,
    referenceId: string,
    by: Caller,
  ): Promise<StoryView> {
    const story = await this.getEntity(id);
    assertReach(story, by.user);
    assertMayHandle(story, by.user);
    this.assertEditable(story);
    const had = (story.evidenceItems ?? []).find(
      (candidate) => candidate.id === referenceId,
    );
    if (!had?.file) return this.get(story.id);
    await this.saveEvidenceItems(story, by, (fresh) => {
      const current = fresh.evidenceItems ?? [];
      const target = current.find((candidate) => candidate.id === referenceId);
      // Gone or already without its file, by someone else's hand: nothing is left to do
      if (!target?.file) return null;
      return {
        items: current.map((candidate) =>
          candidate.id === referenceId
            ? { ...candidate, file: null }
            : candidate,
        ),
        event: {
          action: 'story.evidence_file_removed',
          changes: { reference: target.title },
        },
      };
    });
    await this.storage
      .delete(evidenceFileKey(story.storyId, referenceId))
      .catch(() => undefined);
    return this.get(story.id);
  }

  /** Step 2 done: the report goes to Ready for Review. It needs the research (methodology and notes) and the report fields. */
  async submitForReview(id: string, by: Caller): Promise<StoryView> {
    const story = await this.getEntity(id);
    assertReach(story, by.user);
    assertMayHandle(story, by.user);
    this.assertWorkable(story);
    if (story.status !== 'in_progress') {
      throw new ConflictException(
        story.status === 'pending'
          ? 'Assign the story to someone before it is submitted'
          : `The story is ${statusLabel(story.status)}, so it cannot be submitted`,
      );
    }
    // The research comes first: a report cannot be submitted without how it was checked and what was found
    const missing = [
      ...missingResearchFields(story),
      ...missingReportFields(story),
      // Only asked when the report is submitted; a story already in review without one can still be approved
      ...(story.proposedVerdictId ? [] : ['proposed verdict']),
    ];
    if (missing.length) {
      throw new BadRequestException(
        `Fill in the following before submitting the report: ${missing.join(', ')}`,
      );
    }

    // The verdict the editor sees in the review is the proposed one, unless an editor has already chosen another for this
    // story (an earlier round that was sent back): that choice is kept
    const editorChose = !!verdictSetByOf(
      await this.audit.forEntity('story', story.id),
    );
    const startsAs =
      story.verdictId && editorChose
        ? story.verdictId
        : story.proposedVerdictId;
    const names = async (...ids: (string | null)[]) =>
      Promise.all(
        ids.map(async (verdictId) =>
          verdictId ? (await this.verdicts.get(verdictId)).name : null,
        ),
      );
    const [proposedName, verdictBefore, verdictAfter] = await names(
      story.proposedVerdictId,
      story.verdictId,
      startsAs,
    );

    await this.stories.manager.transaction(async (manager) => {
      await this.change(
        manager,
        story,
        {
          status: 'ready_for_review',
          submittedAt: new Date(),
          verdictId: startsAs,
        },
        // The verdict the editor starts from was worked out from this version of the story: a save at this moment (the
        // proposal changed in another tab) makes the submission fail, not leave the two apart
        { fromStatus: 'in_progress', baseVersion: story.version },
      );
      await this.audit.record(
        {
          by,
          action: 'story.submitted',
          entityType: 'story',
          entityId: story.id,
          changes: {
            storyId: story.storyId,
            status: ['in_progress', 'ready_for_review'],
            proposedVerdict: proposedName,
            ...(startsAs !== story.verdictId
              ? { verdict: [verdictBefore, verdictAfter] }
              : {}),
          },
        },
        manager,
      );
    });
    await this.tell(
      'story_ready_for_review',
      story,
      // A sensitive story is for the reviewers who may handle sensitive stories
      this.peopleWith(
        isSensitive(story)
          ? ['story.review', 'story.handle_sensitive']
          : 'story.review',
        by.user.id,
      ),
      by,
    );
    return this.get(story.id);
  }

  /**
   * Takes a submitted report back: Ready for Review becomes In Progress again, with the same assignee, so it can be
   * edited. Allowed to whoever could have submitted it, until the editor starts the review (ticks a criterion or sets
   * the verdict); after that only the editor can send it back. No remark is needed. If the editor acts at the same
   * moment, only one of the two succeeds: every change raises the version, and this one only happens if the version
   * is still the one read before the audit log was checked.
   */
  async withdrawFromReview(id: string, by: Caller): Promise<StoryView> {
    const story = await this.getEntity(id);
    assertReach(story, by.user);
    assertMayHandle(story, by.user);
    this.assertWorkable(story);
    if (story.status !== 'ready_for_review') {
      throw new ConflictException(
        `The story is ${statusLabel(story.status)}, so it cannot be withdrawn`,
      );
    }
    if (reviewStartedOf(await this.audit.forEntity('story', story.id))) {
      throw new ConflictException(
        'The editor has started the review, so only the editor can send the story back',
      );
    }

    await this.stories.manager.transaction(async (manager) => {
      await this.change(
        manager,
        story,
        { status: 'in_progress' },
        { fromStatus: 'ready_for_review', baseVersion: story.version },
      );
      await this.audit.record(
        {
          by,
          action: 'story.withdrawn',
          entityType: 'story',
          entityId: story.id,
          changes: {
            storyId: story.storyId,
            status: ['ready_for_review', 'in_progress'],
          },
        },
        manager,
      );
    });
    // The reviewers were told the report was ready: tell them it is not, so they do not open it to find it back in progress
    await this.tell(
      'story_withdrawn',
      story,
      this.peopleWith(
        isSensitive(story)
          ? ['story.review', 'story.handle_sensitive']
          : 'story.review',
        by.user.id,
      ),
      by,
    );
    return this.get(story.id);
  }

  /**
   * The editor passes the editorial review: Ready for Review becomes Final Approval. Every item of
   * the review checklist must be ticked and the required report fields filled in.
   */
  async approveReview(id: string, by: Caller): Promise<StoryView> {
    const story = await this.getEntity(id);
    assertMayHandle(story, by.user);
    this.assertWorkable(story);
    if (story.status !== 'ready_for_review') {
      throw new ConflictException(
        `The story is ${statusLabel(story.status)}, so its review cannot be approved`,
      );
    }
    const missing = missingReportFields(story);
    if (missing.length) {
      throw new BadRequestException(
        `Fill in the following before approving: ${missing.join(', ')}`,
      );
    }
    // The editor sets the rating during the editorial review, so a story without one does not go on
    if (!story.verdictId) {
      throw new BadRequestException('Set the verdict before approving');
    }
    const items = await this.criteria.list('review');
    const rows = await this.stories.manager.find(StoryReviewCheck, {
      where: { storyId: story.id, kind: 'review' },
    });
    const ticked = new Set(
      rows
        .filter((row) => row.checked && row.criterionId)
        .map((r) => r.criterionId),
    );
    const left = items.filter((item) => !ticked.has(item.criterion.id));
    if (left.length) {
      throw new BadRequestException(
        `Tick every item of the review checklist before approving (${left.length} left)`,
      );
    }

    const [verdictName, proposedName] = await Promise.all(
      [story.verdictId, story.proposedVerdictId].map(async (verdictId) =>
        verdictId ? (await this.verdicts.get(verdictId)).name : null,
      ),
    );
    await this.stories.manager.transaction(async (manager) => {
      await this.change(
        manager,
        story,
        { status: 'final_approval' },
        { fromStatus: 'ready_for_review' },
      );
      await this.audit.record(
        {
          by,
          action: 'story.review_approved',
          entityType: 'story',
          entityId: story.id,
          changes: {
            storyId: story.storyId,
            status: ['ready_for_review', 'final_approval'],
            // Both, so the log keeps what was proposed apart from what the editor approved
            verdict: verdictName,
            proposedVerdict: proposedName,
          },
        },
        manager,
      );
    });
    await this.tell(
      'story_final_approval',
      story,
      // A sensitive story is for the publishers who may handle sensitive stories
      this.peopleWith(
        isSensitive(story)
          ? ['story.publish', 'story.handle_sensitive']
          : 'story.publish',
        by.user.id,
      ),
      by,
    );
    return this.get(story.id);
  }

  /**
   * Shifts a story left to an earlier status, always with a remark. Who may do it depends on the
   * status it leaves (the person responsible for that step), and only the moves in MOVES_BACK_TO are
   * allowed. Moving back to Pending takes the assignee off. The verdict stays; the checklists of the steps the story goes
   * back through are cleared (see checklistsClearedBy), so the report is checked again from the start.
   */
  async moveBack(
    id: string,
    to: StoryStatus,
    remark: string,
    by: Caller,
  ): Promise<StoryView> {
    const text = this.cleanRemark(remark);
    const story = await this.getEntity(id);
    assertMayHandle(story, by.user);
    if (story.archivedAt) {
      throw new ConflictException(
        `${story.storyId} is archived. Restore it first`,
      );
    }
    const from = story.status as StoryStatus;
    if (from === 'published') {
      throw new ConflictException(
        'A published story has to be unpublished before it can be moved back',
      );
    }
    if (!canMoveBack(from, to)) {
      throw new ConflictException(
        `A story that is ${statusLabel(from)} cannot be moved back to ${statusLabel(to)}`,
      );
    }
    const needed = PERMISSION_TO_MOVE_BACK_FROM[from];
    if (needed && !by.user.permissions.includes(needed)) {
      throw new ForbiddenException(
        `You do not have permission to move a story back from ${statusLabel(from)}`,
      );
    }

    const data: Partial<Story> = { status: to };
    const details: Record<string, unknown> = {};
    if (to === 'pending' && story.assigneeId) {
      const previous =
        (await this.users.findById(story.assigneeId))?.name ?? null;
      data.assigneeId = null;
      details.assignee = [previous, null];
    }

    const cleared = checklistsClearedBy(to);
    await this.stories.manager.transaction(async (manager) => {
      await this.change(manager, story, data, { fromStatus: from });
      if (cleared.length) {
        await manager.delete(StoryReviewCheck, {
          storyId: story.id,
          kind: In(cleared),
        });
      }
      await this.audit.record(
        {
          by,
          action: 'story.moved_back',
          entityType: 'story',
          entityId: story.id,
          reason: text,
          changes: { storyId: story.storyId, status: [from, to], ...details },
        },
        manager,
      );
    });
    // The person who had the story is told why it came back (not when they sent it back themselves)
    if (story.assigneeId && story.assigneeId !== by.user.id) {
      await this.tell('story_returned', story, [story.assigneeId], by, {
        remark: text,
        toStatus: to,
      });
    }
    return this.get(story.id);
  }

  /**
   * Records that the story is on the public site: Final Approval becomes Published. A story that is
   * already Published (it was edited and sent again) keeps its status and only gets an audit event.
   * Whoever asked for the publication has been checked for permission already; this is called by
   * the publishing worker once the site has the story.
   */
  async markPublished(id: string, by: Caller | null): Promise<StoryView> {
    const story = await this.getEntity(id);
    if (story.status === 'published') {
      await this.audit.record({
        by,
        action: 'story.republished',
        entityType: 'story',
        entityId: story.id,
        changes: { storyId: story.storyId, status: story.status },
      });
      return this.get(story.id);
    }
    return this.transition(story, by, {
      from: 'final_approval',
      to: 'published',
      action: 'story.published',
    });
  }

  /**
   * Records that the story is off the public site: Published becomes Unpublished, with the remark
   * the person gave. From Unpublished the story can be moved back to any earlier status.
   */
  async markUnpublished(
    id: string,
    remark: string,
    by: Caller | null,
  ): Promise<StoryView> {
    const story = await this.getEntity(id);
    return this.transition(story, by, {
      from: 'published',
      to: 'unpublished',
      action: 'story.unpublished',
      remark: this.cleanRemark(remark),
    });
  }

  /**
   * The whole life of the story, oldest first: every move with its remark, reassignments, archiving
   * and restoring. Read from the audit log, which records each of them in the same transaction as
   * the change, so there is no second record to keep in step.
   */
  async history(id: string, user?: AuthUser): Promise<StoryHistoryEntry[]> {
    const story = await this.getEntity(id);
    if (user) assertReach(story, user);
    const events = await this.audit.forEntity('story', story.id);
    // The log keeps who did it by name; the role is read from the person's account
    const ids = [...new Set(events.map((e) => e.actorId))].filter(
      (id): id is string => !!id,
    );
    const roles = new Map(
      (await this.users.findByIds(ids)).map((u) => [
        u.id,
        u.role?.name ?? null,
      ]),
    );
    return events.flatMap((event) => {
      const entry = toHistoryEntry(event);
      return entry
        ? [{ ...entry, byRole: roles.get(event.actorId ?? '') ?? null }]
        : [];
    });
  }

  /**
   * Flags the story as Sensitive, or takes the flag off. Only people who may handle sensitive stories and assign stories
   * can (the resolver checks both), and the story must still be worked on. It is the same flag that an optional intake
   * question gives at admission. The reviewers who may handle it are told when it is put on. A story already with someone
   * who may not handle sensitive stories stays with them, read only, until it is given to another person.
   */
  async setSensitive(
    id: string,
    sensitive: boolean,
    by: Caller,
  ): Promise<StoryView> {
    const story = await this.getEntity(id);
    this.assertWorkable(story);
    if (isSensitive(story) === sensitive) return this.get(story.id);
    const flags = STORY_FLAGS.filter((flag) =>
      flag === 'sensitive' ? sensitive : story.flags.includes(flag),
    );
    await this.stories.manager.transaction(async (manager) => {
      await this.change(
        manager,
        story,
        { flags: [...flags] },
        {
          archived: false,
          notStatus: 'published',
        },
      );
      await this.audit.record(
        {
          by,
          action: 'story.flags_changed',
          entityType: 'story',
          entityId: story.id,
          changes: { storyId: story.storyId, flags: [story.flags, flags] },
        },
        manager,
      );
    });
    if (sensitive) {
      await this.tell(
        'story_sensitive',
        story,
        this.peopleWith(
          [
            story.status === 'final_approval' ? 'story.publish' : 'story.review',
            'story.handle_sensitive',
          ],
          by.user.id,
        ),
        by,
      );
    }
    return this.get(story.id);
  }

  /** Editorial review: sets the verdict, or clears it with null. */
  async setVerdict(
    id: string,
    verdictId: string | null,
    by: Caller,
  ): Promise<StoryView> {
    if (verdictId && !isUuid(verdictId)) {
      throw new NotFoundException('Verdict not found');
    }
    const story = await this.getEntity(id);
    assertMayHandle(story, by.user);
    this.assertWorkable(story);
    if (story.status !== 'ready_for_review') {
      throw new ConflictException(
        'The verdict is set while the story is in review',
      );
    }
    const verdict = verdictId ? await this.verdicts.get(verdictId) : null;
    if ((verdict?.verdict.id ?? null) === story.verdictId) {
      return this.get(story.id);
    }
    const before = story.verdictId
      ? (await this.verdicts.get(story.verdictId)).name
      : null;

    await this.stories.manager.transaction(async (manager) => {
      // Only while the story is still in review, so a report withdrawn at this moment is not changed
      await this.change(
        manager,
        story,
        { verdictId: verdict?.verdict.id ?? null },
        { fromStatus: 'ready_for_review' },
      );
      await this.audit.record(
        {
          by,
          action: 'story.verdict_set',
          entityType: 'story',
          entityId: story.id,
          changes: {
            storyId: story.storyId,
            verdict: [before, verdict?.name ?? null],
            // What the fact-checker proposed, so the log shows whether the editor agreed
            proposedVerdict: story.proposedVerdictId
              ? (await this.verdicts.get(story.proposedVerdictId)).name
              : null,
          },
        },
        manager,
      );
    });
    return this.get(story.id);
  }

  /** Editorial review: ticks (or unticks) items of the review checklist. Items not sent stay as they are. */
  async setReviewChecks(
    id: string,
    ticks: ChecklistTick[],
    by: Caller,
  ): Promise<StoryView> {
    return this.setChecks(id, ticks, by, 'review');
  }

  /** Final approval: ticks (or unticks) items of the final quality check. Items not sent stay as they are. */
  async setFinalChecks(
    id: string,
    ticks: ChecklistTick[],
    by: Caller,
  ): Promise<StoryView> {
    return this.setChecks(id, ticks, by, 'final');
  }

  private async setChecks(
    id: string,
    ticks: ChecklistTick[],
    by: Caller,
    kind: 'review' | 'final',
  ): Promise<StoryView> {
    const story = await this.getEntity(id);
    assertMayHandle(story, by.user);
    this.assertWorkable(story);
    const expected = kind === 'review' ? 'ready_for_review' : 'final_approval';
    if (story.status !== expected) {
      throw new ConflictException(
        kind === 'review'
          ? 'The review checklist is filled in while the story is in review'
          : 'The final quality check is filled in while the story is in final approval',
      );
    }

    const items = await this.criteria.list(kind);
    const known = new Set(items.map((item) => item.criterion.id));
    this.assertTicks(ticks, known);
    const sent = new Map(ticks.map((tick) => [tick.criterionId, tick.checked]));

    const existing = await this.stories.manager.find(StoryReviewCheck, {
      where: { storyId: story.id, kind },
    });
    const old = new Map(existing.map((row) => [row.criterionId, row.checked]));
    const lines = items.map((item, position) => ({
      storyId: story.id,
      kind,
      position,
      criterionId: item.criterion.id,
      text: item.text,
      checked:
        sent.get(item.criterion.id) ?? old.get(item.criterion.id) ?? false,
    }));
    const changedLines = lines.filter(
      (line) => line.checked !== (old.get(line.criterionId) ?? false),
    );
    if (!changedLines.length && existing.length) return this.get(story.id);

    await this.stories.manager.transaction(async (manager) => {
      await manager
        .createQueryBuilder()
        .insert()
        .into(StoryReviewCheck)
        .values(lines)
        .orUpdate(['checked', 'text', 'position'], ['storyId', 'criterionId'])
        .execute();
      // Raises the version, and only while the story is still in this step: a report withdrawn at this moment is not ticked
      await this.change(manager, story, {}, { fromStatus: expected });
      await this.audit.record(
        {
          by,
          action:
            kind === 'review' ? 'story.review_checked' : 'story.final_checked',
          entityType: 'story',
          entityId: story.id,
          changes: {
            storyId: story.storyId,
            ticked: `${lines.filter((l) => l.checked).length} of ${lines.length}`,
            changed: Object.fromEntries(
              changedLines.map((line) => [line.text, line.checked]),
            ),
          },
        },
        manager,
      );
    });
    return this.get(story.id);
  }

  /** Throws unless every item of the final quality check is ticked. */
  async assertFinalCheckDone(storyId: string): Promise<void> {
    const items = await this.criteria.list('final');
    if (!items.length) return;
    const rows = await this.stories.manager.find(StoryReviewCheck, {
      where: { storyId, kind: 'final' },
    });
    const ticked = new Set(
      rows
        .filter((row) => row.checked && row.criterionId)
        .map((r) => r.criterionId),
    );
    const left = items.filter((item) => !ticked.has(item.criterion.id));
    if (left.length) {
      throw new BadRequestException(
        `Tick every item of the final quality check before publishing (${left.length} left)`,
      );
    }
  }

  /** Active people whose role holds the permission, other than the one who just acted. */
  private async peopleWith(
    permission: string | string[],
    except: string | undefined,
  ): Promise<string[]> {
    const needed = Array.isArray(permission) ? permission : [permission];
    return (await this.users.findAll())
      .filter(
        (user) =>
          user.isActive &&
          user.id !== except &&
          needed.every((one) => user.role.permissions.includes(one)),
      )
      .map((user) => user.id);
  }

  /** Tells people what happened to a story. Never gets in the way of the work: a failure is only logged. */
  private async tell(
    kind: NotificationKind,
    story: Story,
    recipients: string[] | Promise<string[]>,
    by: Caller | null,
    extra: { remark?: string | null; toStatus?: string | null } = {},
  ): Promise<void> {
    try {
      await this.inbox.notify(await recipients, kind, {
        storyNumber: story.storyId,
        storyTitle: story.title,
        byName: by?.user.name ?? null,
        ...extra,
      });
    } catch {
      // the inbox logs its own failures; looking up who to tell must not fail the work either
    }
  }

  /** Moves a story that is not published to Archived Stories. Nothing is deleted. */
  async archive(
    id: string,
    by: Caller,
    reason?: string | null,
  ): Promise<StoryView> {
    const story = await this.getEntity(id);
    assertMayHandle(story, by.user);
    if (story.archivedAt) {
      throw new ConflictException(`${story.storyId} is already archived`);
    }
    if (story.status === 'published') {
      throw new ConflictException(
        'A published story cannot be archived. Unpublish it first',
      );
    }
    const archiveReason = reason?.trim() ?? '';
    if (archiveReason.length > STORY_LIMITS.reason) {
      throw new BadRequestException(
        `The reason must be at most ${STORY_LIMITS.reason} characters`,
      );
    }

    await this.stories.manager.transaction(async (manager) => {
      await this.change(
        manager,
        story,
        {
          archivedAt: new Date(),
          archivedByName: by.user.name,
          archivedReason: archiveReason || null,
        },
        { notStatus: 'published', archived: false },
      );
      await this.audit.record(
        {
          by,
          action: 'story.archived',
          entityType: 'story',
          entityId: story.id,
          changes: {
            storyId: story.storyId,
            status: story.status,
            ...(archiveReason ? { reason: archiveReason } : {}),
          },
        },
        manager,
      );
    });
    return this.get(story.id);
  }

  async restore(id: string, by: Caller): Promise<StoryView> {
    const story = await this.getEntity(id);
    assertMayHandle(story, by.user);
    if (!story.archivedAt) {
      throw new ConflictException(`${story.storyId} is not archived`);
    }

    await this.stories.manager.transaction(async (manager) => {
      await this.change(
        manager,
        story,
        { archivedAt: null, archivedByName: null, archivedReason: null },
        { archived: true },
      );
      await this.audit.record(
        {
          by,
          action: 'story.restored',
          entityType: 'story',
          entityId: story.id,
          changes: {
            storyId: story.storyId,
            status: story.status,
            archivedBy: story.archivedByName,
            ...(story.archivedReason ? { reason: story.archivedReason } : {}),
          },
        },
        manager,
      );
    });
    return this.get(story.id);
  }

  // ---------------------------------------------------------------- helpers

  /** Refuses a person who may not handle the story, which is flagged as Sensitive, for the steps outside this service (publishing). */
  assertMayHandleStory(story: Story, user: AuthUser): void {
    assertMayHandle(story, user);
  }

  /** The story, once it is known that it can still be edited (so that a picture can be put on it). */
  async forEditing(idOrStoryId: string, viewer?: AuthUser): Promise<Story> {
    const story = await this.getEntity(idOrStoryId);
    if (viewer) {
      assertReach(story, viewer);
      assertMayHandle(story, viewer);
    }
    this.assertEditable(story);
    return story;
  }

  /** The story as it is stored, without the extras of a view. */
  async entity(idOrStoryId: string, viewer?: AuthUser): Promise<Story> {
    const story = await this.getEntity(idOrStoryId);
    if (viewer) assertReach(story, viewer);
    return story;
  }

  private async getEntity(idOrStoryId: string): Promise<Story> {
    const key = idOrStoryId.trim();
    const where = STORY_ID_PATTERN.test(key)
      ? { storyId: key.toUpperCase() }
      : isUuid(key)
        ? { id: key }
        : null;
    const story = where ? await this.stories.findOne({ where }) : null;
    if (!story) throw new NotFoundException('Story not found');
    return story;
  }

  /** Archived and published stories are not worked on any more. */
  private assertWorkable(story: Story): void {
    if (story.archivedAt) {
      throw new ConflictException(
        `${story.storyId} is archived. Restore it first`,
      );
    }
    if (story.status === 'published' || story.status === 'unpublished') {
      throw new ConflictException(
        `${story.storyId} is ${statusLabel(story.status)} and cannot be changed here`,
      );
    }
  }

  /**
   * A story is written while it is Pending or In Progress. Once it is with the editor, in final approval,
   * published or taken off the site, it is read only until it is moved back (a published story first has
   * to be unpublished).
   */
  private assertEditable(story: Story): void {
    if (story.archivedAt) {
      throw new ConflictException(
        `${story.storyId} is archived. Restore it first`,
      );
    }
    if (story.status === 'published') {
      throw new ConflictException(
        `${story.storyId} is published. Unpublish it before changing it`,
      );
    }
    if (story.status !== 'pending' && story.status !== 'in_progress') {
      throw new ConflictException(
        `${story.storyId} is ${statusLabel(story.status)} and cannot be edited. Move it back to In Progress to change it`,
      );
    }
  }

  private assertNew(intake: Intake): void {
    if (intake.state !== 'new') {
      throw new ConflictException(
        `${intake.intakeId} has already been ${intake.state}`,
      );
    }
  }

  private cleanRemark(remark: string): string {
    const text = remark?.trim();
    if (!text) throw new BadRequestException('A remark is required');
    if (text.length > STORY_LIMITS.reason) {
      throw new BadRequestException(
        `The remark must be at most ${STORY_LIMITS.reason} characters`,
      );
    }
    return text;
  }

  /** A status change that is a result of publishing rather than of a person's own step. */
  private async transition(
    story: Story,
    by: Caller | null,
    move: {
      from: StoryStatus;
      to: StoryStatus;
      action: string;
      remark?: string;
    },
  ): Promise<StoryView> {
    if (story.archivedAt) {
      throw new ConflictException(
        `${story.storyId} is archived. Restore it first`,
      );
    }
    if (story.status !== move.from) {
      throw new ConflictException(
        `The story is ${statusLabel(story.status)}, not ${statusLabel(move.from)}`,
      );
    }
    await this.stories.manager.transaction(async (manager) => {
      await this.change(
        manager,
        story,
        { status: move.to },
        { fromStatus: move.from },
      );
      await this.audit.record(
        {
          by,
          action: move.action,
          entityType: 'story',
          entityId: story.id,
          reason: move.remark,
          changes: { storyId: story.storyId, status: [move.from, move.to] },
        },
        manager,
      );
    });
    const told =
      move.to === 'published'
        ? 'story_published'
        : move.to === 'unpublished'
          ? 'story_unpublished'
          : null;
    if (told && story.assigneeId && story.assigneeId !== by?.user.id) {
      await this.tell(told, story, [story.assigneeId], by, {
        remark: move.remark ?? null,
      });
    }
    return this.get(story.id);
  }

  private assertVersion(story: Story, baseVersion?: number): void {
    if (baseVersion !== undefined && baseVersion !== story.version) {
      throw new ConflictException(
        'Someone else has changed this story since you opened it. Reload it to see their changes',
      );
    }
  }

  /**
   * Saves a change and raises the version. `fromStatus` makes the change only happen if the story is
   * still in that status, and `baseVersion` only if nobody has saved since the user loaded it, so
   * two people acting at once cannot both succeed.
   */
  private async change(
    manager: EntityManager,
    story: Story,
    data: Partial<Story>,
    options: {
      fromStatus?: StoryStatus;
      statuses?: StoryStatus[];
      notStatus?: StoryStatus;
      archived?: boolean;
      baseVersion?: number;
    },
  ): Promise<void> {
    const query = manager
      .createQueryBuilder()
      .update(Story)
      .set({ ...data, version: () => '"version" + 1' })
      .where('id = :id', { id: story.id });
    if (options.fromStatus) {
      query.andWhere('status = :fromStatus', {
        fromStatus: options.fromStatus,
      });
    }
    if (options.statuses?.length) {
      query.andWhere('status IN (:...statuses)', {
        statuses: options.statuses,
      });
    }
    if (options.notStatus) {
      query.andWhere('status <> :notStatus', {
        notStatus: options.notStatus,
      });
    }
    if (options.archived === false) {
      query.andWhere('"archivedAt" IS NULL');
    } else if (options.archived === true) {
      query.andWhere('"archivedAt" IS NOT NULL');
    }
    if (options.baseVersion !== undefined) {
      query.andWhere('version = :baseVersion', {
        baseVersion: options.baseVersion,
      });
    }
    const result = await query.execute();
    if (!result.affected) {
      throw new ConflictException(
        'Someone else has changed this story at the same time. Reload it and try again',
      );
    }
  }

  private cleanTitle(title: string): string {
    const value = title?.trim();
    if (!value) throw new BadRequestException('The title is required');
    if (value.length > STORY_LIMITS.title) {
      throw new BadRequestException(
        `The title must be at most ${STORY_LIMITS.title} characters`,
      );
    }
    return value;
  }

  private cleanText(text: string, field: string): string {
    const value = text?.trim() ?? '';
    if (value.length > STORY_LIMITS.text) {
      throw new BadRequestException(
        `The ${field} must be at most ${STORY_LIMITS.text} characters`,
      );
    }
    return value;
  }

  private cleanTagList(tags: string[]): string[] {
    const cleaned = cleanTags(tags);
    if (cleaned.some((tag) => tag.length > STORY_LIMITS.tag)) {
      throw new BadRequestException(
        `A tag must be at most ${STORY_LIMITS.tag} characters`,
      );
    }
    if (cleaned.length > STORY_LIMITS.tags) {
      throw new BadRequestException(
        `At most ${STORY_LIMITS.tags} tags are accepted`,
      );
    }
    return cleaned;
  }

  private assertTicks(ticks: ChecklistTick[], known: Set<string>): void {
    const seen = new Set<string>();
    for (const tick of ticks) {
      if (!known.has(tick.criterionId)) {
        throw new BadRequestException(
          'A checklist item that is not in this checklist was sent',
        );
      }
      if (seen.has(tick.criterionId)) {
        throw new BadRequestException(
          'A checklist item was sent more than once',
        );
      }
      seen.add(tick.criterionId);
    }
  }

  /** Every intake criterion with whether it was ticked; items not sent count as not ticked. */
  private async intakeChecklist(ticks: ChecklistTick[]) {
    const items = await this.criteria.list('intake');
    this.assertTicks(ticks, new Set(items.map((i) => i.criterion.id)));
    const sent = new Map(ticks.map((tick) => [tick.criterionId, tick.checked]));
    const lines = items.map((item, position) => ({
      position,
      criterionId: item.criterion.id,
      text: item.text,
      checked: sent.get(item.criterion.id) ?? false,
    }));
    return {
      lines,
      /** How many required items are not ticked */
      missing: items.filter(
        (item, index) => item.criterion.required && !lines[index].checked,
      ).length,
      /** The flags of the optional items that are ticked, in the order of STORY_FLAGS */
      flags: STORY_FLAGS.filter((flag) =>
        items.some(
          (item, index) =>
            !item.criterion.required &&
            item.criterion.flag === flag &&
            lines[index].checked,
        ),
      ) as string[],
    };
  }

  private async views(stories: Story[], detail: boolean): Promise<StoryView[]> {
    const ids = stories.map((story) => story.id);
    const assigneeIds = [
      ...new Set(stories.map((s) => s.assigneeId).filter(Boolean)),
    ] as string[];
    const [people, intakes, intakeChecks, reviewChecks, events] =
      await Promise.all([
        this.users.findByIds(assigneeIds),
        detail ? this.intakes.forStory(ids) : Promise.resolve([] as Intake[]),
        detail && ids.length
          ? this.stories.manager.find(IntakeChecklistResult, {
              where: { intake: { storyId: In(ids) } },
              relations: { intake: true },
            })
          : Promise.resolve([] as IntakeChecklistResult[]),
        detail && ids.length
          ? this.stories.manager.find(StoryReviewCheck, {
              where: { storyId: In(ids) },
            })
          : Promise.resolve([] as StoryReviewCheck[]),
        detail
          ? Promise.all(
              stories.map((story) => this.audit.forEntity('story', story.id)),
            )
          : Promise.resolve([] as AuditEvent[][]),
      ]);
    const names = new Map(people.map((user) => [user.id, user.name]));

    return stories.map((story, index) => ({
      story,
      assignee: story.assigneeId
        ? {
            id: story.assigneeId,
            name: names.get(story.assigneeId) ?? 'Unknown user',
          }
        : null,
      intakes: intakes.filter((intake) => intake.storyId === story.id),
      intakeChecklist: intakeChecks
        .filter((row) => row.intake?.storyId === story.id)
        .sort((a, b) => a.position - b.position)
        .map(({ text, checked }) => ({ text, checked })),
      reviewChecklist: reviewChecks
        .filter((row) => row.storyId === story.id && row.kind === 'review')
        .sort((a, b) => a.position - b.position)
        .map(({ text, checked }) => ({ text, checked })),
      finalChecklist: reviewChecks
        .filter((row) => row.storyId === story.id && row.kind === 'final')
        .sort((a, b) => a.position - b.position)
        .map(({ text, checked }) => ({ text, checked })),
      lastRemark: detail ? lastRemarkOf(historyOf(events[index])) : null,
      researchSavedAt: detail ? researchSavedAtOf(events[index]) : null,
      verdictSetBy: detail ? verdictSetByOf(events[index]) : null,
      reviewStarted: detail ? reviewStartedOf(events[index]) : false,
      submitterNotice: detail ? submitterNoticeOf(events[index]) : null,
    }));
  }
}
