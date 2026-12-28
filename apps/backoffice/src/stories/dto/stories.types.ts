import {
  Field,
  ID,
  InputType,
  Int,
  ObjectType,
  registerEnumType,
} from '@nestjs/graphql';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDate,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { User } from '@iverify/backoffice-db';
import { StoryHistoryEntry } from '../story-history';
import { JsonScalar } from '../../common/json.scalar';
import { StoryFlagEnum } from '../../common/story-flags';
import { avatarUrlOf } from '../../users/avatar';
import { EVIDENCE_LIMITS, EvidenceKind, evidenceOf } from '../evidence';
import { STORY_LIMITS, StoryCounts, StoryView } from '../stories.service';

export enum EvidenceKindEnum {
  MEDIA = 'media',
  DOCUMENT = 'document',
  SOURCE = 'source',
}
registerEnumType(EvidenceKindEnum, {
  name: 'EvidenceKind',
  description:
    'What a reference is: a photo or video, a document, or a person or place',
});

@ObjectType('StoryReference')
export class StoryReferenceType {
  @Field(() => ID)
  id: string;

  @Field(() => EvidenceKindEnum)
  kind: EvidenceKind;

  @Field()
  title: string;

  @Field({ description: 'When it was observed or published, as written' })
  observed: string;

  @Field({ description: 'A web address, or empty' })
  link: string;

  @Field({ description: 'How it supports or refutes the claim' })
  notes: string;

  @Field(() => String, { nullable: true })
  fileName: string | null;

  @Field(() => String, { nullable: true })
  fileMimeType: string | null;

  @Field(() => Int, { nullable: true })
  fileSize: number | null;

  @Field(() => String, {
    nullable: true,
    description:
      'Where the file of the reference can be fetched (sign in is needed), or null when it has none',
  })
  fileUrl: string | null;
}

@InputType()
export class StoryReferenceInput {
  @Field(() => ID, {
    description:
      'Chosen by the screen for a new reference (letters, digits, - and _), and kept for an existing one',
  })
  @IsString()
  @MaxLength(64)
  id: string;

  @Field(() => EvidenceKindEnum)
  @IsEnum(EvidenceKindEnum)
  kind: EvidenceKind;

  @Field()
  @IsString()
  @MaxLength(EVIDENCE_LIMITS.title)
  title: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(EVIDENCE_LIMITS.observed)
  observed?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(EVIDENCE_LIMITS.link)
  link?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(EVIDENCE_LIMITS.notes)
  notes?: string | null;
}

export enum StoryStatusEnum {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  READY_FOR_REVIEW = 'ready_for_review',
  FINAL_APPROVAL = 'final_approval',
  PUBLISHED = 'published',
  UNPUBLISHED = 'unpublished',
}
registerEnumType(StoryStatusEnum, {
  name: 'StoryStatus',
  description:
    'PENDING until someone is assigned, IN_PROGRESS while it is researched and written, READY_FOR_REVIEW from submission until the editor approves the review, FINAL_APPROVAL until a supervisor publishes it, then PUBLISHED and UNPUBLISHED. Archived is not a status: see archivedAt.',
});

@ObjectType('StoryAssignee')
export class StoryAssigneeType {
  @Field(() => ID)
  id: string;

  @Field()
  name: string;
}

@ObjectType('ChecklistLine')
export class ChecklistLineType {
  @Field({ description: 'The item as it read when it was recorded' })
  text: string;

  @Field()
  checked: boolean;
}

@ObjectType('StoryIntake')
export class StoryIntakeType {
  @Field(() => ID)
  id: string;

  @Field()
  intakeId: string;

  @Field()
  channel: string;

  @Field(() => String, { nullable: true })
  url: string | null;

  @Field()
  receivedAt: Date;

  @Field(() => [String], {
    description:
      'The files that came with it: web addresses, or paths on this API (/tipline/media/...) that need the access token',
  })
  attachmentUrls: string[];
}

@ObjectType('StoryRemark')
export class StoryRemarkType {
  @Field()
  remark: string;

  @Field(() => String, { nullable: true })
  byName: string | null;

  @Field()
  at: Date;

  @Field(() => StoryStatusEnum, { nullable: true })
  fromStatus: StoryStatusEnum | null;

  @Field(() => StoryStatusEnum)
  toStatus: StoryStatusEnum;
}

export enum SubmitterNoticeStateEnum {
  SENT = 'sent',
  FAILED = 'failed',
  NO_EMAIL_ADDRESS = 'no_address',
  NOT_CONFIGURED = 'not_configured',
}
registerEnumType(SubmitterNoticeStateEnum, {
  name: 'SubmitterNoticeState',
  description:
    'SENT when at least one person was emailed, FAILED when sending did not work, NO_EMAIL_ADDRESS when the claim came with none, NOT_CONFIGURED when email is not set up on this server',
});

/** What came of emailing the people who sent the claim in, when the story was published. Holds no address. */
@ObjectType('SubmitterNotice')
export class SubmitterNoticeType {
  @Field(() => SubmitterNoticeStateEnum)
  state: SubmitterNoticeStateEnum;

  @Field(() => Int, { description: 'How many people were emailed' })
  count: number;

  @Field(() => Int, { description: 'How many could not be reached' })
  failed: number;

  @Field({ description: 'When it was done' })
  at: Date;
}

/** One entry of a story's history. */
@ObjectType('StoryStatusChange')
export class StoryStatusChangeType {
  @Field(() => ID)
  id: string;

  @Field({
    description:
      'admitted, advanced, sent_back, withdrawn, reassigned, archived or restored',
  })
  kind: string;

  @Field(() => StoryStatusEnum, {
    nullable: true,
    description: 'Empty for the admission that created the story',
  })
  fromStatus: StoryStatusEnum | null;

  @Field(() => StoryStatusEnum, {
    description:
      'The same as fromStatus for reassigning, archiving and restoring',
  })
  toStatus: StoryStatusEnum;

  @Field(() => String, { nullable: true })
  remark: string | null;

  @Field(() => JsonScalar, {
    nullable: true,
    description: 'Extra facts, such as the assignee before and after',
  })
  details: unknown;

  @Field(() => String, { nullable: true })
  byName: string | null;

  @Field(() => String, {
    nullable: true,
    description: 'The role the person has now',
  })
  byRole: string | null;

  @Field()
  at: Date;
}

export const toStoryStatusChangeType = (
  entry: StoryHistoryEntry,
): StoryStatusChangeType => ({
  id: entry.id,
  kind: entry.kind,
  fromStatus: entry.fromStatus as StoryStatusEnum | null,
  toStatus: entry.toStatus as StoryStatusEnum,
  remark: entry.remark,
  details: entry.details,
  byName: entry.byName,
  byRole: entry.byRole ?? null,
  at: entry.at,
});

/** What a list of stories shows. */
@ObjectType('StorySummary')
export class StorySummaryType {
  @Field(() => ID)
  id: string;

  @Field({ description: 'The readable ID, such as STO-2026-0031' })
  storyId: string;

  @Field()
  title: string;

  @Field(() => StoryStatusEnum)
  status: StoryStatusEnum;

  @Field(() => StoryAssigneeType, { nullable: true })
  assignee: StoryAssigneeType | null;

  @Field(() => ID, { nullable: true })
  verdictId: string | null;

  @Field(() => ID, { nullable: true })
  categoryId: string | null;

  @Field(() => [String])
  tags: string[];

  @Field(() => [StoryFlagEnum], {
    description:
      'The risk flags that optional intake questions ticked at admission gave the story',
  })
  flags: StoryFlagEnum[];

  @Field(() => Int, {
    description:
      'Raised by every change. Send it back as baseVersion when saving to be told if someone else saved first',
  })
  version: number;

  @Field(() => Date, {
    nullable: true,
    description: 'Set while the story is in Archived Stories',
  })
  archivedAt: Date | null;

  @Field(() => String, { nullable: true })
  archivedByName: string | null;

  @Field(() => String, {
    nullable: true,
    description: 'Why it was archived, if the person said',
  })
  archivedReason: string | null;

  @Field()
  createdAt: Date;

  @Field()
  updatedAt: Date;
}

/** One story with everything the wizard shows. */
@ObjectType('Story')
export class StoryType extends StorySummaryType {
  @Field(() => ID, {
    nullable: true,
    description:
      'The verdict the fact-checker proposed while writing the report. The editor gives the verdict itself in the review (verdictId), which starts as this one',
  })
  proposedVerdictId: string | null;

  @Field({ description: 'The claim as submitted, edited when admitting' })
  description: string;

  @Field({
    description:
      'Step 1: the tools and techniques used, in order, so an editor can repeat the checks',
  })
  methodology: string;

  @Field({ description: 'Step 1' })
  researchNotes: string;

  @Field({
    description: 'Step 2: describes the picture for people who cannot see it',
  })
  imageAltText: string;

  @Field({ description: 'Step 2: the claim' })
  claim: string;

  @Field()
  subtitle: string;

  @Field()
  ratingJustification: string;

  @Field()
  evidenceAndReferences: string;

  @Field(() => [StoryReferenceType], {
    description:
      'The references one by one, numbered in this order ([1], [2], ...). evidenceAndReferences is the same as text.',
  })
  evidence: StoryReferenceType[];

  @Field(() => String, {
    nullable: true,
    description: 'Who set the verdict the story has, from the log',
  })
  verdictSetByName: string | null;

  @Field(() => Date, { nullable: true })
  submittedAt: Date | null;

  @Field(() => String, {
    nullable: true,
    description:
      'Where the picture of the story can be fetched (sign in is needed), or null while it has none and the default thumbnail is used',
  })
  imageUrl: string | null;

  @Field(() => Int, {
    nullable: true,
    description:
      'The ID Meedan Check gave this item, for a story imported from a Meedan workspace. Null for stories made here',
  })
  checkId: number | null;

  @Field(() => [StoryIntakeType], {
    description: 'The intakes admitted into this story, oldest first',
  })
  intakes: StoryIntakeType[];

  @Field(() => [ChecklistLineType], {
    description: 'The intake checklist as ticked when the intake was admitted',
  })
  intakeChecklist: ChecklistLineType[];

  @Field(() => [ChecklistLineType], {
    description: 'The review checklist as ticked in editorial review',
  })
  reviewChecklist: ChecklistLineType[];

  @Field(() => [ChecklistLineType], {
    description: 'The final quality check as ticked in final approval',
  })
  finalChecklist: ChecklistLineType[];

  @Field(() => StoryRemarkType, {
    nullable: true,
    description:
      'The remark that came with the move into the current status, if any. Older remarks are in storyHistory',
  })
  lastRemark: StoryRemarkType | null;

  @Field(() => Date, {
    nullable: true,
    description:
      'When the claim, the research notes, the evidence or the category were last saved; null if they never were',
  })
  researchSavedAt: Date | null;

  @Field(() => SubmitterNoticeType, {
    nullable: true,
    description:
      'What came of emailing the people who sent the claim in when the story was published (no address is given); null when nothing was recorded, as for a story published before this was kept',
  })
  submitterNotice: SubmitterNoticeType | null;

  @Field({
    description:
      'Whether the editor has started the review of the report as it was last submitted (ticked a criterion or set the verdict). Until then the person who submitted it can withdraw it. False in lists',
  })
  reviewStarted: boolean;
}

export const toStorySummaryType = ({
  story,
  assignee,
}: StoryView): StorySummaryType => ({
  id: story.id,
  storyId: story.storyId,
  title: story.title,
  status: story.status as StoryStatusEnum,
  assignee,
  verdictId: story.verdictId,
  categoryId: story.categoryId,
  tags: story.tags,
  flags: story.flags as StoryFlagEnum[],
  version: story.version,
  archivedAt: story.archivedAt,
  archivedByName: story.archivedByName,
  archivedReason: story.archivedReason ?? null,
  createdAt: story.createdAt,
  updatedAt: story.updatedAt,
});

export const toStoryType = (view: StoryView): StoryType => ({
  ...toStorySummaryType(view),
  proposedVerdictId: view.story.proposedVerdictId,
  description: view.story.description,
  methodology: view.story.methodology,
  researchNotes: view.story.researchNotes,
  imageAltText: view.story.imageAltText,
  claim: view.story.claim,
  subtitle: view.story.subtitle,
  ratingJustification: view.story.ratingJustification,
  evidenceAndReferences: view.story.evidenceAndReferences,
  evidence: evidenceOf(view.story).map((item) => ({
    id: item.id,
    kind: item.kind,
    title: item.title,
    observed: item.observed,
    link: item.link,
    notes: item.notes,
    fileName: item.file?.name ?? null,
    fileMimeType: item.file?.mimeType ?? null,
    fileSize: item.file?.size ?? null,
    fileUrl: item.file
      ? `/stories/${encodeURIComponent(view.story.storyId)}/evidence/${encodeURIComponent(item.id)}`
      : null,
  })),
  verdictSetByName: view.verdictSetBy ?? null,
  submittedAt: view.story.submittedAt,
  checkId: view.story.checkId,
  imageUrl: view.story.imageUpdatedAt
    ? `/stories/${view.story.id}/image?v=${view.story.imageUpdatedAt.getTime()}`
    : null,
  intakes: view.intakes.map(
    ({ id, intakeId, channel, url, receivedAt, attachmentUrls }) => ({
      id,
      intakeId,
      channel,
      url,
      receivedAt,
      attachmentUrls,
    }),
  ),
  intakeChecklist: view.intakeChecklist,
  reviewChecklist: view.reviewChecklist,
  finalChecklist: view.finalChecklist,
  researchSavedAt: view.researchSavedAt,
  reviewStarted: view.reviewStarted,
  submitterNotice: view.submitterNotice && {
    state: view.submitterNotice.state as SubmitterNoticeStateEnum,
    count: view.submitterNotice.count,
    failed: view.submitterNotice.failed,
    at: view.submitterNotice.at,
  },
  lastRemark: view.lastRemark && {
    ...view.lastRemark,
    fromStatus: view.lastRemark.fromStatus as StoryStatusEnum | null,
    toStatus: view.lastRemark.toStatus as StoryStatusEnum,
  },
});

@ObjectType('StoryPage')
export class StoryPageType {
  @Field(() => [StorySummaryType])
  items: StorySummaryType[];

  @Field(() => Int, { description: 'How many stories match in all' })
  total: number;
}

@ObjectType('StoryTag')
export class StoryTagType {
  @Field({ description: 'Lower case, as stories keep it' })
  tag: string;

  @Field(() => Int, { description: 'How many live stories carry it' })
  count: number;
}

@ObjectType('StoryCounts')
export class StoryCountsType {
  @Field(() => Int)
  pending: number;

  @Field(() => Int)
  inProgress: number;

  @Field(() => Int)
  readyForReview: number;

  @Field(() => Int)
  finalApproval: number;

  @Field(() => Int, {
    description:
      'Published stories; when a period is asked for, those that went on the website within it',
  })
  published: number;

  @Field(() => Int)
  unpublished: number;

  @Field(() => Int, { description: 'In Archived Stories' })
  archived: number;
}

export const toStoryCountsType = ({
  byStatus,
  archived,
}: StoryCounts): StoryCountsType => ({
  pending: byStatus.pending,
  inProgress: byStatus.in_progress,
  readyForReview: byStatus.ready_for_review,
  finalApproval: byStatus.final_approval,
  published: byStatus.published,
  unpublished: byStatus.unpublished,
  archived,
});

@ObjectType('AssignableUser')
export class AssignableUserType {
  @Field(() => ID)
  id: string;

  @Field()
  name: string;

  /** The role's name in the language of the person asking, if it has been translated into it */
  @Field()
  roleName: string;

  /** Where the person's picture is read, or null when they have none */
  @Field(() => String, { nullable: true })
  avatarUrl?: string | null;
}

export const toAssignableUserType = (
  user: User,
  roleName: string = user.role.name,
): AssignableUserType => ({
  id: user.id,
  name: user.name,
  roleName,
  avatarUrl: avatarUrlOf(user),
});

@InputType()
export class StoryFilterInput {
  @Field(() => StoryStatusEnum, { nullable: true })
  @IsOptional()
  @IsEnum(StoryStatusEnum)
  status?: StoryStatusEnum;

  @Field(() => ID, { nullable: true })
  @IsOptional()
  @IsUUID()
  assigneeId?: string;

  @Field(() => ID, { nullable: true })
  @IsOptional()
  @IsUUID()
  verdictId?: string;

  @Field(() => StoryFlagEnum, {
    nullable: true,
    description: 'Only the stories that carry this flag',
  })
  @IsOptional()
  @IsEnum(StoryFlagEnum)
  flag?: StoryFlagEnum;

  @Field(() => ID, { nullable: true })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @Field(() => String, {
    nullable: true,
    description:
      'The tipline the story came through: website, radio, whatsapp, messenger (by the channel of its intakes)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  channel?: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(STORY_LIMITS.tag)
  tag?: string;

  @Field(() => String, {
    nullable: true,
    description: 'Matches the Story ID, title, claim and tags',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @Field(() => Boolean, {
    nullable: true,
    description: 'true lists Archived Stories instead of the live ones',
  })
  @IsOptional()
  @IsBoolean()
  archived?: boolean;

  @Field(() => Date, {
    nullable: true,
    description: 'Created from (when the story was admitted)',
  })
  @IsOptional()
  @IsDate()
  from?: Date;

  @Field(() => Date, { nullable: true, description: 'Created until' })
  @IsOptional()
  @IsDate()
  to?: Date;

  @Field(() => Boolean, {
    nullable: true,
    description:
      'true lists the most recently changed first, instead of the newest',
  })
  @IsOptional()
  @IsBoolean()
  updatedFirst?: boolean;
}

@InputType()
export class ChecklistTickInput {
  @Field(() => ID)
  @IsUUID()
  criterionId: string;

  @Field()
  @IsBoolean()
  checked: boolean;
}

@InputType()
export class AdmitIntakeInput {
  @Field(() => ID, { description: 'The database ID or the Intake ID' })
  @IsString()
  @MaxLength(64)
  intakeId: string;

  @Field({ description: 'Required; the intake suggests one as suggestedTitle' })
  @IsString()
  @MaxLength(STORY_LIMITS.title)
  title: string;

  @Field(() => String, {
    nullable: true,
    description: "The claim text; the intake's own when left out",
  })
  @IsOptional()
  @IsString()
  @MaxLength(STORY_LIMITS.text)
  description?: string;

  @Field(() => [ChecklistTickInput], {
    nullable: true,
    description:
      'Intake checklist items that were ticked; the rest count as not ticked, and every required item has to be ticked',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ChecklistTickInput)
  checklist?: ChecklistTickInput[];

  @Field(() => [ID], {
    nullable: true,
    description:
      'Other new intakes to admit into the same story, picked from the similar ones. None are attached automatically',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  additionalIntakeIds?: string[];
}

@InputType()
export class UpdateStoryInput {
  @Field(() => ID)
  @IsString()
  @MaxLength(64)
  id: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(STORY_LIMITS.title)
  title?: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(STORY_LIMITS.text)
  description?: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(STORY_LIMITS.text)
  methodology?: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(STORY_LIMITS.text)
  researchNotes?: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(STORY_LIMITS.altText)
  imageAltText?: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(STORY_LIMITS.text)
  claim?: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(STORY_LIMITS.text)
  subtitle?: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(STORY_LIMITS.text)
  ratingJustification?: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(STORY_LIMITS.text)
  evidenceAndReferences?: string;

  @Field(() => [StoryReferenceInput], {
    nullable: true,
    description:
      'The references one by one. Replaces the list, and evidenceAndReferences is written from it (that text is then ignored if sent)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(EVIDENCE_LIMITS.items)
  @ValidateNested({ each: true })
  @Type(() => StoryReferenceInput)
  evidence?: StoryReferenceInput[];

  @Field(() => [String], {
    nullable: true,
    description:
      'Replaces the tags. Lower-cased; empty and repeated tags are dropped',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  tags?: string[];

  @Field(() => ID, {
    nullable: true,
    description: 'The category to file the story under; null takes it off',
  })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @Field(() => ID, {
    nullable: true,
    description:
      'The verdict you propose while writing the report; null takes it off. The editor decides the verdict in the review',
  })
  @IsOptional()
  @IsUUID()
  proposedVerdictId?: string | null;

  @Field(() => Int, {
    nullable: true,
    description:
      'The version you were looking at. The save is refused if someone saved after it',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  baseVersion?: number;
}
