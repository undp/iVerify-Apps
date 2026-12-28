import {
  Field,
  ID,
  InputType,
  Int,
  ObjectType,
  registerEnumType,
} from '@nestjs/graphql';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  Length,
  Matches,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { WORKSPACE_PATTERN } from './meedan.client';
import type { ImportJob } from './migration-import.service';
import type {
  CheckInput,
  CheckJob,
  CheckReport,
  CheckStatus,
  CountOf,
  Finding,
  NameMatch,
  Problem,
  Severity,
} from './migration-check.service';

export enum FindingSeverity {
  MUST = 'must',
  SHOULD = 'should',
  INFO = 'info',
}
registerEnumType(FindingSeverity, {
  name: 'MigrationFindingSeverity',
  description:
    'MUST: fix it before importing. SHOULD: the import works but the result is poorer. INFO: for the reader.',
});

export enum CheckState {
  RUNNING = 'running',
  DONE = 'done',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}
registerEnumType(CheckState, { name: 'MigrationCheckState' });

/** A Meedan name that stands for one that exists here. */
@InputType()
export class MigrationAliasInput {
  @Field({ description: 'The name as Meedan has it' })
  @IsString()
  @Length(1, 200)
  from: string;

  @Field({ description: 'The name of the verdict or category here' })
  @IsString()
  @Length(1, 200)
  to: string;
}

const aliasesOf = (list?: MigrationAliasInput[]): Record<string, string> =>
  Object.fromEntries((list ?? []).map(({ from, to }) => [from, to]));

/** What the person types, plus the choices that shape the reading. The key is used for this call only. */
@InputType()
export class MeedanConnectionInput {
  @Field({ description: 'The workspace (team) name in Meedan Check' })
  @IsString()
  @Matches(WORKSPACE_PATTERN, {
    message:
      'The workspace name has letters, digits, dashes and underscores only',
  })
  workspace: string;

  @Field({
    description:
      'The API key of the workspace. Used for this call and never stored or logged',
  })
  @IsString()
  @Length(1, 500)
  // A key is made of visible characters; a space, a new line or an accented letter pasted with it is a mistake
  @Matches(/^[\x21-\x7E]+$/, {
    message:
      'The API key has characters a key does not have: check that nothing else was pasted with it',
  })
  apiKey: string;

  @Field({ description: 'Items created from this date on (a date or a time)' })
  @IsISO8601()
  startDate: string;

  @Field({ nullable: true, description: 'Items created up to this date' })
  @IsOptional()
  @IsISO8601()
  endDate?: string;

  @Field({
    description:
      'The language the workspace named its tasks and statuses in, such as es-hn',
  })
  @IsString()
  @Matches(/^[a-z]{2,3}(-[a-z0-9]{2,8}){0,2}$/i, {
    message: 'The language must be a language code such as es-hn',
  })
  language: string;

  @Field({
    nullable: true,
    defaultValue: 'final_approval',
    description:
      'Where an item that has a verdict but was never published goes in: ready_for_review or final_approval',
  })
  @IsOptional()
  @IsIn(['ready_for_review', 'final_approval'])
  resolvedStatus: 'ready_for_review' | 'final_approval';

  @Field(() => [MigrationAliasInput], {
    nullable: true,
    description:
      'Meedan verdict names that stand for a verdict that exists here',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => MigrationAliasInput)
  verdictAliases?: MigrationAliasInput[];

  @Field(() => [MigrationAliasInput], {
    nullable: true,
    description: 'The same for categories',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => MigrationAliasInput)
  categoryAliases?: MigrationAliasInput[];

  @Field({
    nullable: true,
    defaultValue: false,
    description:
      'Import only: fetch the picture of each story from its report and keep it',
  })
  @IsOptional()
  @IsBoolean()
  importImages: boolean;
}

export const toCheckInput = (input: MeedanConnectionInput): CheckInput => ({
  workspace: input.workspace,
  apiKey: input.apiKey,
  startDate: input.startDate,
  endDate: input.endDate || null,
  language: input.language,
  resolvedStatus: input.resolvedStatus ?? 'final_approval',
  verdictAliases: aliasesOf(input.verdictAliases),
  categoryAliases: aliasesOf(input.categoryAliases),
});

@ObjectType('MeedanProbe')
export class MeedanProbeType {
  @Field() teamName: string;
  @Field(() => Int) itemsInWorkspace: number;
  @Field(() => Int, { description: 'Items that match the dates' })
  matching: number;
}

@ObjectType('MigrationSetup')
export class MigrationSetupType {
  @Field(() => [String]) labelLanguages: string[];
  @Field({ description: 'The language the site is published in' })
  serverLanguage: string;
  @Field({ description: 'Whether pictures can be kept' })
  storageConfigured: boolean;
}

@ObjectType('MigrationCount')
export class CountOfType implements CountOf {
  @Field() name: string;
  @Field(() => Int) count: number;
}

@ObjectType('MigrationNameMatch')
export class NameMatchType implements NameMatch {
  @Field() name: string;
  @Field(() => Int) stories: number;
  @Field({
    description: 'Whether a verdict or category by this name is here already',
  })
  found: boolean;
}

@ObjectType('MigrationProblem')
export class ProblemType implements Problem {
  @Field(() => Int) checkId: number;
  @Field() message: string;
}

@ObjectType('MigrationFinding')
export class FindingType {
  @Field() code: string;
  @Field(() => FindingSeverity) severity: Severity;
  @Field(() => Int) count: number;
  @Field(() => String, { nullable: true }) detail: string | null;
}

@ObjectType('MigrationReport')
export class CheckReportType {
  @Field() teamName: string;
  @Field(() => Int) itemsInWorkspace: number;
  @Field(() => Int) matching: number;
  @Field(() => Int) read: number;
  @Field(() => Int) wouldCreate: number;
  @Field(() => Int) alreadyHere: number;
  @Field(() => Int) cannotImport: number;
  @Field(() => [ProblemType]) problems: Problem[];
  @Field(() => [CountOfType]) byMeedanStatus: CountOf[];
  @Field(() => [CountOfType]) byReportState: CountOf[];
  @Field(() => [CountOfType]) byImportedStatus: CountOf[];
  @Field(() => Int) withRatingJustification: number;
  @Field(() => Int) withEvidence: number;
  @Field(() => Int) evidenceInOldFormat: number;
  @Field(() => Int) withCategory: number;
  @Field(() => Int) withReportHeadline: number;
  @Field(() => Int) withPicture: number;
  @Field(() => Int) withSubmitterEmail: number;
  @Field(() => [NameMatchType]) verdicts: NameMatch[];
  @Field(() => [NameMatchType]) categories: NameMatch[];
  @Field(() => [FindingType]) findings: Finding[];
  @Field({ description: 'Nothing has to be fixed before importing' })
  ready: boolean;
}

@ObjectType('MigrationCheck')
export class CheckType {
  @Field(() => ID) id: string;
  @Field(() => CheckState) status: CheckStatus;
  @Field() workspace: string;
  @Field() startDate: string;
  @Field(() => String, { nullable: true }) endDate: string | null;
  @Field(() => Date) startedAt: Date;
  @Field(() => Date, { nullable: true }) finishedAt: Date | null;
  @Field(() => Int, { description: 'Items read so far' }) read: number;
  @Field(() => Int, { description: 'Items in all that match' }) total: number;
  @Field(() => CheckReportType, { nullable: true })
  report: CheckReport | null;
  @Field(() => String, {
    nullable: true,
    description: 'key, workspace, unreachable, busy, invalid or unexpected',
  })
  failure: string | null;
  @Field(() => String, { nullable: true }) failureMessage: string | null;
}

export enum ImportState {
  RUNNING = 'running',
  DONE = 'done',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}
registerEnumType(ImportState, { name: 'MigrationImportState' });

@ObjectType('MigrationImport')
export class ImportType {
  @Field(() => ID) id: string;
  @Field(() => ImportState) status: ImportJob['status'];
  @Field() workspace: string;
  @Field(() => Date) startedAt: Date;
  @Field(() => Date, { nullable: true }) finishedAt: Date | null;
  @Field() importImages: boolean;
  @Field(() => Int, { description: 'Items read so far' }) read: number;
  @Field(() => Int, { description: 'Items in all that match' }) total: number;
  @Field(() => Int) created: number;
  @Field(() => Int) alreadyHere: number;
  @Field(() => Int) failed: number;
  @Field(() => [ProblemType]) failures: Problem[];
  @Field(() => [CountOfType]) warnings: CountOf[];
  @Field(() => String, { nullable: true }) failure: string | null;
  @Field(() => String, { nullable: true }) failureMessage: string | null;
}

export const toImportType = (job: ImportJob): ImportType => ({
  id: job.id,
  status: job.status,
  workspace: job.workspace,
  startedAt: job.startedAt,
  finishedAt: job.finishedAt,
  importImages: job.importImages,
  read: job.read,
  total: job.total,
  created: job.created,
  alreadyHere: job.alreadyHere,
  failed: job.failed,
  failures: job.failures,
  warnings: job.warnings,
  failure: job.failure,
  failureMessage: job.failureMessage,
});

export const toCheckType = (job: CheckJob): CheckType => ({
  id: job.id,
  status: job.status,
  workspace: job.workspace,
  startDate: job.startDate,
  endDate: job.endDate,
  startedAt: job.startedAt,
  finishedAt: job.finishedAt,
  read: job.read,
  total: job.total,
  report: job.report,
  failure: job.failure,
  failureMessage: job.failureMessage,
});
