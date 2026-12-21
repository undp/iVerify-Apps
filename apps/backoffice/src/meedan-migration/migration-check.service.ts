import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditService } from '../audit/audit.service';
import { Caller } from '../common/caller';
import { AppConfig } from '../config/configuration';
import {
  StoryImportOutcome,
  StoryImportService,
} from '../story-import/story-import.service';
import type { ImportStoryInput } from '../story-import/story-import.types';
import {
  isKnownLabelLanguage,
  labelLanguages,
  MEEDAN_LABEL_LANGUAGES,
} from './meedan-labels';
import {
  mapMeedanItem,
  norm,
  type ItemFacts,
  type ResolvedStatus,
} from './meedan-mapper';
import { MeedanClient, MeedanError, PAGE_SIZE } from './meedan.client';
import type { MeedanCredentials, MeedanRange } from './meedan.types';

export type CheckStatus = 'running' | 'done' | 'failed' | 'cancelled';
export type Severity = 'must' | 'should' | 'info';

/**
 * The things the report can say. The screen has the words for each (in every language), so what is sent is a
 * code, a count and, for a few, a short detail.
 */
export type FindingCode =
  | 'nothing_to_import'
  | 'cannot_import'
  | 'verdict_missing'
  | 'no_verdict'
  | 'category_missing'
  | 'server_language'
  | 'no_storage'
  | 'not_assigned'
  | 'already_here'
  | 'titles_from_claim'
  | 'titles_shortened'
  | 'pictures_not_checked';

export interface Finding {
  code: FindingCode;
  severity: Severity;
  count: number;
  detail: string | null;
}

export interface NameMatch {
  name: string;
  stories: number;
  /** Whether the back office has a verdict or category by this name (in English or in the language of the site) */
  found: boolean;
}

export interface CountOf {
  name: string;
  count: number;
}

export interface Problem {
  checkId: number;
  message: string;
}

export interface CheckReport {
  teamName: string;
  itemsInWorkspace: number;
  matching: number;
  read: number;
  wouldCreate: number;
  alreadyHere: number;
  cannotImport: number;
  /** The first few that cannot be imported, with why */
  problems: Problem[];
  byMeedanStatus: CountOf[];
  byReportState: CountOf[];
  byImportedStatus: CountOf[];
  withRatingJustification: number;
  withEvidence: number;
  evidenceInOldFormat: number;
  withCategory: number;
  withReportHeadline: number;
  withPicture: number;
  withSubmitterEmail: number;
  verdicts: NameMatch[];
  categories: NameMatch[];
  findings: Finding[];
  /** No finding that has to be fixed first */
  ready: boolean;
}

export interface CheckJob {
  id: string;
  ownerId: string;
  workspace: string;
  startDate: string;
  endDate: string | null;
  language: string;
  resolvedStatus: ResolvedStatus;
  status: CheckStatus;
  startedAt: Date;
  finishedAt: Date | null;
  /** Items read so far and in all */
  read: number;
  total: number;
  report: CheckReport | null;
  /** Why it stopped, when it failed: a code the screen has words for, never the key */
  failure: MeedanError['kind'] | 'unexpected' | null;
  failureMessage: string | null;
}

export interface CheckInput extends MeedanCredentials, MeedanRange {
  language: string;
  resolvedStatus: ResolvedStatus;
}

/** Stories sent to the dry run together; the same as the most one import request can carry */
const BATCH = 100;
const MAX_PROBLEMS = 200;
/** A finished check is kept this long for the person to read, then forgotten */
const KEEP_MS = 3 * 60 * 60 * 1000;
/** Checks kept in memory at once; finished ones are dropped to make room, so only this many running ones refuse a start */
const MAX_JOBS = 20;
/** The most a check may take in all, so one that never ends cannot hold its person's place for ever */
export const MAX_RUN_MS = 45 * 60 * 1000;
/** Pages read beyond what the count asked of Meedan says there should be */
const PAGE_SLACK = 5;
/** Statuses a story cannot sensibly be in without a verdict */
const NEEDS_VERDICT = new Set([
  'ready_for_review',
  'final_approval',
  'published',
  'unpublished',
]);

const bump = (map: Map<string, number>, key: string, by = 1) =>
  map.set(key, (map.get(key) ?? 0) + by);
const counted = (map: Map<string, number>): CountOf[] =>
  [...map.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

/**
 * The dry run of a migration: reads the workspace, maps every item as the import will, asks the import what it
 * would do with each and reports what is missing here. It writes nothing but one line in the audit log. A check is
 * a background job kept in memory (it is read only, so losing it in a restart costs nothing); the key given to
 * start it is held only by the running job and is not part of anything that is stored, logged or returned.
 */
@Injectable()
export class MigrationCheckService {
  private readonly logger = new Logger(MigrationCheckService.name);
  private readonly jobs = new Map<string, CheckJob>();
  private readonly stops = new Map<string, AbortController>();

  constructor(
    private readonly meedan: MeedanClient,
    private readonly imports: StoryImportService,
    private readonly audit: AuditService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  /** What the screen needs to offer: the languages of Meedan's labels, and the site's own settings. */
  setup() {
    return {
      labelLanguages: MEEDAN_LABEL_LANGUAGES,
      serverLanguage: this.config.get('publishing', { infer: true }).language,
      storageConfigured: !!this.config.get('storage', { infer: true }).bucket,
    };
  }

  /** Whether Meedan accepts the key and the workspace, and how many items match. Nothing is kept. */
  async probe(input: CheckInput) {
    this.assertLanguage(input.language);
    return this.meedan.probe(input, input);
  }

  /** Starts a check and answers at once; its progress is read with `get`. */
  async start(input: CheckInput, by: Caller): Promise<CheckJob> {
    this.assertLanguage(input.language);
    this.forget();
    const mine = [...this.jobs.values()].filter(
      (job) => job.ownerId === by.user.id,
    );
    if (mine.some((job) => job.status === 'running')) {
      throw new ConflictException('A check of yours is still running');
    }
    // The earlier checks of this person are over: only the newest is kept
    for (const job of mine) this.jobs.delete(job.id);
    this.makeRoom();
    const job: CheckJob = {
      id: randomUUID(),
      ownerId: by.user.id,
      workspace: input.workspace,
      startDate: input.startDate,
      endDate: input.endDate ?? null,
      language: input.language,
      resolvedStatus: input.resolvedStatus,
      status: 'running',
      startedAt: new Date(),
      finishedAt: null,
      read: 0,
      total: 0,
      report: null,
      failure: null,
      failureMessage: null,
    };
    const stop = new AbortController();
    this.jobs.set(job.id, job);
    this.stops.set(job.id, stop);
    // The key is in this call only: not in the job, which is what is returned and kept
    void this.run(job, input, stop.signal, by);
    return job;
  }

  /** A check by its ID; only the person who started it can read it. */
  get(id: string, userId: string): CheckJob {
    this.forget();
    const job = this.jobs.get(id);
    if (!job || job.ownerId !== userId) {
      throw new NotFoundException('There is no such check');
    }
    return job;
  }

  /** Stops a running check; one that is over is left as it is. */
  cancel(id: string, userId: string): CheckJob {
    const job = this.get(id, userId);
    if (job.status === 'running') this.stops.get(id)?.abort();
    return job;
  }

  private assertLanguage(language: string): void {
    if (!isKnownLabelLanguage(language)) {
      throw new BadRequestException(
        'There are no Meedan task and status names for this language',
      );
    }
  }

  /** When the store is full, the oldest finished check goes; only if all of them are running is a start refused. */
  private makeRoom(): void {
    if (this.jobs.size < MAX_JOBS) return;
    const finished = [...this.jobs.values()]
      .filter((job) => job.finishedAt)
      .sort((a, b) => a.finishedAt!.getTime() - b.finishedAt!.getTime());
    if (!finished.length) {
      throw new ConflictException(
        'Too many checks are running; try again later',
      );
    }
    this.jobs.delete(finished[0].id);
  }

  private forget(): void {
    const limit = Date.now() - KEEP_MS;
    for (const [id, job] of this.jobs) {
      if (job.finishedAt && job.finishedAt.getTime() < limit) {
        this.jobs.delete(id);
      }
    }
  }

  private async run(
    job: CheckJob,
    credentials: CheckInput,
    signal: AbortSignal,
    by: Caller,
  ): Promise<void> {
    try {
      const probe = await this.meedan.probe(credentials, credentials, signal);
      job.total = probe.matching;
      job.report = await this.read(job, credentials, probe, signal);
      job.status = 'done';
    } catch (error) {
      if (signal.aborted) {
        job.status = 'cancelled';
      } else {
        job.status = 'failed';
        if (error instanceof MeedanError) {
          job.failure = error.kind;
          job.failureMessage = error.message;
        } else {
          job.failure = 'unexpected';
          job.failureMessage = 'The check stopped because of a fault here';
          this.logger.error(
            `A migration check failed: ${(error as Error).message}`,
          );
        }
      }
    } finally {
      job.finishedAt = new Date();
      this.stops.delete(job.id);
      await this.record(job, by);
    }
  }

  private async record(job: CheckJob, by: Caller): Promise<void> {
    try {
      const report = job.report;
      await this.audit.record({
        by,
        action: 'migration.checked',
        entityType: 'migration',
        entityId: job.id,
        changes: {
          workspace: job.workspace,
          startDate: job.startDate,
          endDate: job.endDate,
          language: job.language,
          result: job.status,
          failure: job.failure,
          read: job.read,
          wouldCreate: report?.wouldCreate ?? null,
          alreadyHere: report?.alreadyHere ?? null,
          cannotImport: report?.cannotImport ?? null,
          ready: report?.ready ?? null,
        },
      });
    } catch (error) {
      this.logger.warn(
        `A migration check was not recorded: ${(error as Error).message}`,
      );
    }
  }

  private async read(
    job: CheckJob,
    credentials: CheckInput,
    probe: { teamName: string; itemsInWorkspace: number; matching: number },
    signal: AbortSignal,
  ): Promise<CheckReport> {
    const tally = {
      byMeedanStatus: new Map<string, number>(),
      byReportState: new Map<string, number>(),
      byImportedStatus: new Map<string, number>(),
      verdicts: new Map<string, NameMatch>(),
      categories: new Map<string, NameMatch>(),
      problems: [] as Problem[],
      wouldCreate: 0,
      alreadyHere: 0,
      cannotImport: 0,
      verdictMissing: 0,
      noVerdict: 0,
      categoryMissing: 0,
      notAssigned: 0,
      facts: {
        withRatingJustification: 0,
        withEvidence: 0,
        evidenceInOldFormat: 0,
        withCategory: 0,
        withReportHeadline: 0,
        withPicture: 0,
        withSubmitterEmail: 0,
        titlesFromClaim: 0,
        titlesShortened: 0,
      },
    };
    const ofName = (
      map: Map<string, NameMatch>,
      name: string,
      found: boolean,
    ) => {
      const key = norm(name);
      const entry = map.get(key) ?? { name, stories: 0, found };
      entry.stories += 1;
      map.set(key, entry);
    };
    const addFacts = (facts: ItemFacts, status: string) => {
      bump(tally.byMeedanStatus, facts.meedanStatus || '(none)');
      bump(tally.byReportState, facts.reportState);
      bump(tally.byImportedStatus, status);
      const f = tally.facts;
      if (facts.hasRatingJustification) f.withRatingJustification += 1;
      if (facts.hasEvidence) f.withEvidence += 1;
      if (facts.evidenceInOldFormat) f.evidenceInOldFormat += 1;
      if (facts.hasCategory) f.withCategory += 1;
      if (facts.hasReportHeadline) f.withReportHeadline += 1;
      if (facts.hasPicture) f.withPicture += 1;
      if (facts.hasSubmitterEmail) f.withSubmitterEmail += 1;
      if (facts.titleFromClaim) f.titlesFromClaim += 1;
      if (facts.titleShortened) f.titlesShortened += 1;
    };

    let cursor: string | null = null;
    let more = true;
    let pages = 0;
    // Meedan counts the items; a few more pages than that needs means it is not moving on
    const mostPages = Math.ceil(probe.matching / PAGE_SIZE) + PAGE_SLACK;
    while (more) {
      if (Date.now() - job.startedAt.getTime() > MAX_RUN_MS) {
        throw new MeedanError('busy', 'The check took too long');
      }
      if (++pages > mostPages) {
        throw new MeedanError('invalid', 'Meedan did not stop sending pages');
      }
      const page = await this.meedan.page(
        credentials,
        credentials,
        cursor,
        signal,
      );
      const mapped = page.nodes.map((node) =>
        mapMeedanItem(node, {
          language: credentials.language,
          resolvedStatus: credentials.resolvedStatus,
        }),
      );
      for (let at = 0; at < mapped.length; at += BATCH) {
        const slice = mapped.slice(at, at + BATCH);
        const items: ImportStoryInput[] = slice.map((entry) => entry.item);
        const checks = await this.imports.check(items);
        checks.forEach((check, index) => {
          const { item, facts } = slice[index];
          addFacts(facts, item.status);
          if (check.outcome === StoryImportOutcome.DUPLICATE) {
            tally.alreadyHere += 1;
            return;
          }
          if (check.outcome === StoryImportOutcome.FAILED) {
            tally.cannotImport += 1;
            if (tally.problems.length < MAX_PROBLEMS) {
              tally.problems.push({
                checkId: item.checkId,
                message: check.message ?? 'It cannot be imported',
              });
            }
            return;
          }
          tally.wouldCreate += 1;
          if (item.verdict?.trim()) {
            ofName(tally.verdicts, item.verdict, !check.unmatchedVerdict);
          }
          if (item.category?.trim()) {
            ofName(tally.categories, item.category, !check.unmatchedCategory);
          }
          if (NEEDS_VERDICT.has(item.status)) {
            if (!item.verdict?.trim()) tally.noVerdict += 1;
            else if (check.unmatchedVerdict) tally.verdictMissing += 1;
          }
          if (check.unmatchedCategory) tally.categoryMissing += 1;
          if (
            ['in_progress', 'ready_for_review', 'final_approval'].includes(
              item.status,
            )
          ) {
            tally.notAssigned += 1;
          }
        });
      }
      job.read += page.nodes.length;
      // A page that does not move the cursor on would be read for ever
      more =
        page.hasNextPage &&
        page.nodes.length > 0 &&
        !!page.endCursor &&
        page.endCursor !== cursor;
      cursor = page.endCursor;
    }

    return this.report(credentials, probe, job, tally);
  }

  private report(
    credentials: CheckInput,
    probe: { teamName: string; itemsInWorkspace: number; matching: number },
    job: CheckJob,
    tally: {
      byMeedanStatus: Map<string, number>;
      byReportState: Map<string, number>;
      byImportedStatus: Map<string, number>;
      verdicts: Map<string, NameMatch>;
      categories: Map<string, NameMatch>;
      problems: Problem[];
      wouldCreate: number;
      alreadyHere: number;
      cannotImport: number;
      verdictMissing: number;
      noVerdict: number;
      categoryMissing: number;
      notAssigned: number;
      facts: Record<string, number>;
    },
  ): CheckReport {
    const findings: Finding[] = [];
    const add = (
      code: FindingCode,
      severity: Severity,
      count: number,
      detail: string | null = null,
    ) => {
      if (count > 0 || code === 'pictures_not_checked') {
        findings.push({ code, severity, count, detail });
      }
    };
    if (job.read === 0) add('nothing_to_import', 'must', 1);
    add('cannot_import', 'must', tally.cannotImport);
    add('verdict_missing', 'must', tally.verdictMissing);
    add('no_verdict', 'should', tally.noVerdict);
    add('category_missing', 'should', tally.categoryMissing);

    const server = this.config.get('publishing', { infer: true }).language;
    const meedanLanguage = labelLanguages(credentials.language)[0] ?? '';
    const unmatchedNames =
      tally.verdictMissing + tally.categoryMissing + tally.noVerdict > 0;
    if (
      unmatchedNames &&
      server.split('-')[0] !== meedanLanguage.split('-')[0]
    ) {
      add('server_language', 'should', 1, `${server}|${meedanLanguage}`);
    }
    if (
      tally.facts.withPicture > 0 &&
      !this.config.get('storage', { infer: true }).bucket
    ) {
      add('no_storage', 'should', tally.facts.withPicture);
    }
    add('not_assigned', 'info', tally.notAssigned);
    add('already_here', 'info', tally.alreadyHere);
    add('titles_from_claim', 'info', tally.facts.titlesFromClaim);
    add('titles_shortened', 'info', tally.facts.titlesShortened);
    add('pictures_not_checked', 'info', tally.facts.withPicture);

    const byName = (a: NameMatch, b: NameMatch) =>
      Number(a.found) - Number(b.found) ||
      b.stories - a.stories ||
      a.name.localeCompare(b.name);
    return {
      teamName: probe.teamName,
      itemsInWorkspace: probe.itemsInWorkspace,
      matching: probe.matching,
      read: job.read,
      wouldCreate: tally.wouldCreate,
      alreadyHere: tally.alreadyHere,
      cannotImport: tally.cannotImport,
      problems: tally.problems,
      byMeedanStatus: counted(tally.byMeedanStatus),
      byReportState: counted(tally.byReportState),
      byImportedStatus: counted(tally.byImportedStatus),
      withRatingJustification: tally.facts.withRatingJustification,
      withEvidence: tally.facts.withEvidence,
      evidenceInOldFormat: tally.facts.evidenceInOldFormat,
      withCategory: tally.facts.withCategory,
      withReportHeadline: tally.facts.withReportHeadline,
      withPicture: tally.facts.withPicture,
      withSubmitterEmail: tally.facts.withSubmitterEmail,
      verdicts: [...tally.verdicts.values()].sort(byName),
      categories: [...tally.categories.values()].sort(byName),
      findings,
      ready: !findings.some((finding) => finding.severity === 'must'),
    };
  }
}
