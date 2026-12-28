import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { Caller } from '../common/caller';
import {
  StoryImportOutcome,
  StoryImportService,
} from '../story-import/story-import.service';
import type { ImportStoryInput } from '../story-import/story-import.types';
import { mapMeedanItem } from './meedan-mapper';
import { MAX_IMPORT_MS, readPages } from './meedan-reader';
import { MeedanClient, MeedanError } from './meedan.client';
import {
  BLOCKING_FINDINGS,
  fingerprintOf,
  MigrationCheckService,
  NEEDS_VERDICT,
  type CheckInput,
  type CountOf,
  type Problem,
} from './migration-check.service';

export type ImportState = 'running' | 'done' | 'failed' | 'cancelled';

export interface ImportJob {
  id: string;
  ownerId: string;
  workspace: string;
  status: ImportState;
  startedAt: Date;
  finishedAt: Date | null;
  importImages: boolean;
  /** What it was started with, for the audit log (never the key) */
  startDate: string;
  endDate: string | null;
  language: string;
  checkId: string;
  /** Items read so far, and in all */
  read: number;
  total: number;
  created: number;
  alreadyHere: number;
  failed: number;
  /** The first stories that could not be saved, with why */
  failures: Problem[];
  /** What was left out or could not be matched, counted, most often first */
  warnings: CountOf[];
  failure: MeedanError['kind'] | 'unexpected' | null;
  failureMessage: string | null;
}

const BATCH = 100;
const MAX_FAILURES = 200;
const MAX_WARNING_KINDS = 200;
const KEEP_MS = 3 * 60 * 60 * 1000;

/**
 * The second half of the migration wizard: the import itself. It starts only from a finished check of the same
 * person made with the same settings that had nothing blocking, so what is imported is what was checked. It reads the
 * workspace a page at a time and gives each page to the story import, which never adds a story twice, so stopping it
 * or running it again is safe. Like a check it is a background job in memory, and the key is held by the running job
 * only: not stored, logged, audited or returned. One import runs at a time.
 */
@Injectable()
export class MigrationImportService {
  private readonly logger = new Logger(MigrationImportService.name);
  private readonly jobs = new Map<string, ImportJob>();
  private readonly stops = new Map<string, AbortController>();
  private readonly warnings = new Map<string, Map<string, number>>();

  constructor(
    private readonly meedan: MeedanClient,
    private readonly imports: StoryImportService,
    private readonly checks: MigrationCheckService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Starts the import and answers at once. `checkId` is the finished check this import follows;
   * `acknowledgeSkipped` says the person knows the stories that cannot be imported are left out.
   */
  async start(
    input: CheckInput,
    checkId: string,
    acknowledgeSkipped: boolean,
    importImages: boolean,
    by: Caller,
  ): Promise<ImportJob> {
    const check = this.checks.get(checkId, by.user.id);
    if (check.status !== 'done' || !check.report) {
      throw new BadRequestException('That check has not finished');
    }
    if (check.fingerprint !== fingerprintOf(input)) {
      throw new BadRequestException(
        'The settings are not the ones the check was made with: check again first',
      );
    }
    const blocking = check.report.findings.filter((finding) =>
      BLOCKING_FINDINGS.includes(finding.code),
    );
    if (blocking.length) {
      throw new BadRequestException(
        'The check found something that has to be fixed first: check again once it is',
      );
    }
    if (check.report.cannotImport > 0 && !acknowledgeSkipped) {
      throw new BadRequestException(
        'Some stories cannot be imported; confirm that they are left out',
      );
    }
    this.forget();
    if ([...this.jobs.values()].some((job) => job.status === 'running')) {
      throw new ConflictException('An import is already running');
    }
    // The person's earlier imports are over: only the newest is kept
    for (const [id, earlier] of this.jobs) {
      if (earlier.ownerId === by.user.id) {
        this.jobs.delete(id);
        this.warnings.delete(id);
      }
    }

    const job: ImportJob = {
      id: randomUUID(),
      ownerId: by.user.id,
      workspace: input.workspace,
      status: 'running',
      startedAt: new Date(),
      finishedAt: null,
      importImages,
      startDate: input.startDate,
      endDate: input.endDate ?? null,
      language: input.language,
      checkId,
      read: 0,
      total: check.report.matching,
      created: 0,
      alreadyHere: 0,
      failed: 0,
      failures: [],
      warnings: [],
      failure: null,
      failureMessage: null,
    };
    const stop = new AbortController();
    this.jobs.set(job.id, job);
    this.stops.set(job.id, stop);
    this.warnings.set(job.id, new Map());
    // The key is in this call only: not in the job, which is what is returned and kept
    void this.run(job, input, stop.signal, by);
    return job;
  }

  get(id: string, userId: string): ImportJob {
    this.forget();
    const job = this.jobs.get(id);
    if (!job || job.ownerId !== userId) {
      throw new NotFoundException('There is no such import');
    }
    return job;
  }

  /** Stops a running import after the page it is on; what was added stays. */
  cancel(id: string, userId: string): ImportJob {
    const job = this.get(id, userId);
    if (job.status === 'running') this.stops.get(id)?.abort();
    return job;
  }

  private forget(): void {
    const limit = Date.now() - KEEP_MS;
    for (const [id, job] of this.jobs) {
      if (job.finishedAt && job.finishedAt.getTime() < limit) {
        this.jobs.delete(id);
        this.warnings.delete(id);
      }
    }
  }

  private async run(
    job: ImportJob,
    credentials: CheckInput,
    signal: AbortSignal,
    by: Caller,
  ): Promise<void> {
    try {
      const probe = await this.meedan.probe(credentials, credentials, signal);
      job.total = probe.matching;
      await readPages(
        this.meedan,
        credentials,
        probe.matching,
        job.startedAt,
        signal,
        async (nodes) => {
          const items: ImportStoryInput[] = nodes.map(
            (node) =>
              mapMeedanItem(node, {
                language: credentials.language,
                resolvedStatus: credentials.resolvedStatus,
                verdictAliases: credentials.verdictAliases,
                categoryAliases: credentials.categoryAliases,
              }).item,
          );
          for (let at = 0; at < items.length; at += BATCH) {
            await this.importSlice(job, items.slice(at, at + BATCH), by);
          }
          job.read += nodes.length;
        },
        MAX_IMPORT_MS,
      );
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
          job.failureMessage = 'The import stopped because of a fault here';
          this.logger.error(
            `A migration import failed: ${(error as Error).message}`,
          );
        }
      }
    } finally {
      job.finishedAt = new Date();
      this.stops.delete(job.id);
      await this.record(job, by);
    }
  }

  /**
   * The check was made earlier and Meedan, or the verdicts here, may have changed since. So each slice is looked at once
   * more, and a story that needs a verdict that is not here now is not imported (it would come in without one and a
   * later run would never mend it, since it is already here): it is listed as failed, to be fixed and run again.
   */
  private async importSlice(
    job: ImportJob,
    slice: ImportStoryInput[],
    by: Caller,
  ): Promise<void> {
    const checks = await this.imports.check(slice);
    const blocked = new Map<number, string>();
    checks.forEach((check, index) => {
      if (
        check.outcome === StoryImportOutcome.WOULD_CREATE &&
        check.unmatchedVerdict &&
        NEEDS_VERDICT.has(slice[index].status)
      ) {
        blocked.set(index, check.unmatchedVerdict);
      }
    });
    const wanted = slice.filter((_, index) => !blocked.has(index));
    const results = wanted.length
      ? await this.imports.import(wanted, false, by, job.importImages)
      : [];
    results.forEach((result, index) => this.count(job, wanted[index], result));
    for (const [index, name] of blocked) {
      job.failed += 1;
      if (job.failures.length < MAX_FAILURES) {
        job.failures.push({
          checkId: slice[index].checkId,
          message: `The verdict "${name}" is not here (changed since the check), so the story was not imported`,
        });
      }
    }
  }

  private count(
    job: ImportJob,
    item: ImportStoryInput,
    result: {
      outcome: StoryImportOutcome;
      message: string | null;
      warnings: string[];
    },
  ): void {
    if (result.outcome === StoryImportOutcome.CREATED) job.created += 1;
    else if (result.outcome === StoryImportOutcome.DUPLICATE) {
      job.alreadyHere += 1;
    } else if (result.outcome === StoryImportOutcome.FAILED) {
      job.failed += 1;
      if (job.failures.length < MAX_FAILURES) {
        job.failures.push({
          checkId: item.checkId,
          message: result.message ?? 'It could not be imported',
        });
      }
    }
    const kinds = this.warnings.get(job.id);
    if (!kinds) return;
    for (const warning of result.warnings) {
      if (kinds.has(warning) || kinds.size < MAX_WARNING_KINDS) {
        kinds.set(warning, (kinds.get(warning) ?? 0) + 1);
      }
    }
    job.warnings = [...kinds.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }

  private async record(job: ImportJob, by: Caller): Promise<void> {
    try {
      await this.audit.record({
        by,
        action: 'migration.imported',
        entityType: 'migration',
        entityId: job.id,
        changes: {
          workspace: job.workspace,
          result: job.status,
          failure: job.failure,
          read: job.read,
          created: job.created,
          alreadyHere: job.alreadyHere,
          failed: job.failed,
          images: job.importImages,
          startDate: job.startDate,
          endDate: job.endDate,
          language: job.language,
          checkId: job.checkId,
        },
      });
    } catch (error) {
      this.logger.warn(
        `A migration import was not recorded: ${(error as Error).message}`,
      );
    }
  }
}
