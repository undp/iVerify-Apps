import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { Caller } from '../common/caller';
import { AppConfig } from '../config/configuration';
import { Publication, PublicationAction, Story } from '@iverify/backoffice-db';
import { StoriesService, StoryView } from '../stories/stories.service';
import { missingReportFields, statusLabel } from '../stories/story-workflow';
import { ContentPublisher, PublishingError } from './content-publisher';
import { SubmitterNotifier } from '../notifications/submitter-notifier';
import { PublishableBuilder } from './publishable-builder';

/** Seconds to wait before the next try, after the first failure, the second, and so on. */
export const RETRY_DELAYS_SECONDS = [30, 120, 600, 1800, 3600];
/** A job the worker took and never finished (it crashed, say) is picked up again after this long. */
const STUCK_AFTER_MINUTES = 10;
const MAX_ERROR_LENGTH = 1000;

const isUniqueViolation = (error: unknown): boolean =>
  (error as { driverError?: { code?: string } })?.driverError?.code === '23505';

/**
 * Sends stories to the public site and takes them off again, through whichever bridge is set up.
 * Publishing happens in the background, not in the request of the person who asked: the request
 * only queues it, and a worker sends it, retrying with growing delays when the site is unreachable
 * or busy. The worker only ever sees the publishing fields of a story and the bridge's opaque
 * reference to the item it made, so it knows nothing of the site itself.
 */
@Injectable()
export class PublicationsService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(PublicationsService.name);
  private timer?: NodeJS.Timeout;
  private working = false;

  constructor(
    @InjectRepository(Publication)
    private readonly publications: Repository<Publication>,
    private readonly stories: StoriesService,
    private readonly builder: PublishableBuilder,
    private readonly publisher: ContentPublisher,
    private readonly submitters: SubmitterNotifier,
    private readonly audit: AuditService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  onApplicationBootstrap(): void {
    const { pollSeconds } = this.config.get('publishing', { infer: true });
    this.timer = setInterval(() => void this.work(), pollSeconds * 1000);
    this.timer.unref();
    // Pick up what was waiting when the app was stopped
    void this.work();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  isConfigured(): boolean {
    return this.publisher.isConfigured();
  }

  get language(): string {
    return this.config.get('publishing', { infer: true }).language;
  }

  /** What was last asked for the story and where it stands, or null if it was never sent. */
  findForStory(storyId: string): Promise<Publication | null> {
    return this.publications.findOne({ where: { storyId } });
  }

  /** Whether the story still reads as it did when it was last sent. */
  async isUpToDate(story: Story, publication: Publication): Promise<boolean> {
    const publishable = await this.builder.build(story);
    return this.builder.fingerprint(publishable) === publication.contentHash;
  }

  // ---------------------------------------------------------------- requests

  /**
   * Queues sending the story to the site: a story in Final Approval is published, and a Published
   * story that was edited is sent again to update the item on the site. Whoever calls this has
   * been checked for permission.
   */
  async requestPublish(idOrStoryId: string, by: Caller): Promise<StoryView> {
    this.assertConfigured();
    const { story } = await this.stories.get(idOrStoryId);
    this.stories.assertMayHandleStory(story, by.user);
    this.assertNotArchived(story);
    if (story.status !== 'final_approval' && story.status !== 'published') {
      throw new ConflictException(
        `The story is ${statusLabel(story.status)}: it has to be in final approval to be published`,
      );
    }
    const missing = missingReportFields(story);
    if (missing.length) {
      throw new BadRequestException(
        `Fill in the following before publishing: ${missing.join(', ')}`,
      );
    }
    // Also when a published story is sent again: the rating is part of what the site shows
    if (!story.verdictId) {
      throw new BadRequestException(
        story.status === 'published'
          ? 'Set the verdict before sending the story again: unpublish it, then return it to the editorial review to set one'
          : 'Set the verdict before publishing: return the story to the editorial review to set it',
      );
    }
    await this.stories.assertFinalCheckDone(story.id);
    await this.enqueue(story, 'publish', null, by);
    return this.stories.get(story.id);
  }

  /** Queues taking a published story off the site, with the reason. */
  async requestUnpublish(
    idOrStoryId: string,
    remark: string,
    by: Caller,
  ): Promise<StoryView> {
    this.assertConfigured();
    const reason = remark?.trim();
    if (!reason) throw new BadRequestException('A remark is required');
    const { story } = await this.stories.get(idOrStoryId);
    this.stories.assertMayHandleStory(story, by.user);
    this.assertNotArchived(story);
    if (story.status !== 'published') {
      throw new ConflictException(
        `The story is ${statusLabel(story.status)}, so there is nothing to take off the site`,
      );
    }
    await this.enqueue(story, 'unpublish', reason, by);
    return this.stories.get(story.id);
  }

  /** Puts a publication that gave up back in the queue, for when the cause has been fixed. */
  async retry(idOrStoryId: string, by: Caller): Promise<StoryView> {
    this.assertConfigured();
    const { story } = await this.stories.get(idOrStoryId);
    this.stories.assertMayHandleStory(story, by.user);
    this.assertNotArchived(story);
    const publication = await this.findForStory(story.id);
    if (publication?.state !== 'failed') {
      throw new ConflictException('There is no failed publication to retry');
    }
    const needed =
      publication.action === 'unpublish' ? 'story.unpublish' : 'story.publish';
    if (!by.user.permissions.includes(needed)) {
      throw new ForbiddenException(
        `Retrying this ${publication.action} requires the ${needed} permission`,
      );
    }
    if (publication.action === 'publish') {
      if (!story.verdictId) {
        throw new BadRequestException(
          'Set the verdict before publishing: return the story to the editorial review to set it',
        );
      }
      await this.stories.assertFinalCheckDone(story.id);
    }
    await this.publications.update(
      { id: publication.id, state: 'failed' },
      {
        state: 'queued',
        attempts: 0,
        lastError: null,
        nextAttemptAt: new Date(),
        finishedAt: null,
        requestedById: by.user.id,
        requestedByName: by.user.name,
        requestedByEmail: by.user.email,
        requestedIp: by.ip,
        requestedAt: new Date(),
      },
    );
    await this.audit.record({
      by,
      action: 'story.publication_requested',
      entityType: 'story',
      entityId: story.id,
      changes: {
        storyId: story.storyId,
        request: publication.action,
        retry: true,
      },
    });
    this.kick();
    return this.stories.get(story.id);
  }

  /**
   * Emails again the people who sent the claim in and have not been told yet: those whose email failed when the story
   * was published, or all of them if email was not set up then, and anyone whose claim was attached to the story since.
   * Those who were told are not emailed twice. What came of it is recorded like at the publication, so the story shows it.
   */
  async resendSubmitterEmails(
    idOrStoryId: string,
    by: Caller,
  ): Promise<StoryView> {
    const { story } = await this.stories.get(idOrStoryId);
    this.stories.assertMayHandleStory(story, by.user);
    if (story.archivedAt || story.status !== 'published') {
      throw new ConflictException(
        'Only a published story has people to email again',
      );
    }
    const publication = await this.findForStory(story.id);
    if (
      publication?.state !== 'done' ||
      publication.action !== 'publish' ||
      !publication.url
    ) {
      throw new ConflictException(
        'The story has no address on the site to point the senders to',
      );
    }
    await this.audit.record({
      by,
      action: 'story.submitters_resend_requested',
      entityType: 'story',
      entityId: story.id,
      changes: { storyId: story.storyId },
    });
    // The notifier never throws for a failed email: that is recorded as the outcome
    await this.submitters.storyPublished(story, publication.url);
    return this.stories.get(story.id);
  }

  // ---------------------------------------------------------------- the worker

  /** Looks for work soon, without making the caller wait for it. */
  kick(): void {
    setImmediate(() => void this.work());
  }

  /** Sends what is due, one publication at a time, until nothing is left. Safe to call at any time. */
  async work(): Promise<void> {
    if (this.working || !this.publisher.isConfigured()) return;
    this.working = true;
    try {
      await this.recoverStuck();
      for (let job = await this.claim(); job; job = await this.claim()) {
        await this.process(job);
      }
    } catch (error) {
      this.logger.error(
        `Publishing worker failed: ${(error as Error).message}`,
      );
    } finally {
      this.working = false;
    }
  }

  /** `startedAt` is also the last sign of life, so a long upload that goes on is not taken for a stuck one. */
  private async markAlive(job: Publication): Promise<void> {
    await this.publications.update(
      { id: job.id, state: 'working' },
      { startedAt: new Date() },
    );
  }

  private async recoverStuck(): Promise<void> {
    await this.publications.query(
      `UPDATE "publications" SET "state" = 'queued'
       WHERE "state" = 'working' AND "startedAt" < now() - ($1 || ' minutes')::interval`,
      [String(STUCK_AFTER_MINUTES)],
    );
  }

  /**
   * Takes the next due publication, counting the attempt. Several instances can run this at once:
   * a row that another one is taking is skipped, so no publication is sent twice at the same time.
   */
  private async claim(): Promise<Publication | null> {
    const result = await this.publications.query(
      `UPDATE "publications"
       SET "state" = 'working', "startedAt" = now(), "attempts" = "attempts" + 1
       WHERE "id" = (
         SELECT "id" FROM "publications"
         WHERE "state" = 'queued' AND "nextAttemptAt" <= now()
         ORDER BY "nextAttemptAt", "requestedAt"
         LIMIT 1
         FOR UPDATE SKIP LOCKED
       )
       RETURNING *`,
    );
    const rows: Publication[] = Array.isArray(result[0]) ? result[0] : result;
    return rows.length ? this.publications.create(rows[0]) : null;
  }

  private async process(job: Publication): Promise<void> {
    try {
      const { story } = await this.stories.get(job.storyId);
      if (job.action === 'publish') {
        await this.send(job, story);
      } else {
        await this.takeOff(job, story);
      }
    } catch (error) {
      await this.fail(job, error);
    }
  }

  private async send(job: Publication, story: Story): Promise<void> {
    if (
      story.archivedAt ||
      (story.status !== 'final_approval' && story.status !== 'published')
    ) {
      throw new PublishingError(
        `The story is ${story.archivedAt ? 'archived' : statusLabel(story.status)}, so it cannot be published`,
        false,
      );
    }
    // A request made before the verdict was required, or one put back by retry, is checked here too
    if (!story.verdictId) {
      throw new PublishingError(
        'Set the verdict before publishing: return the story to the editorial review to set it',
        false,
      );
    }
    const publishable = await this.builder.build(story);
    const item = await this.publisher.publish(publishable, job.reference, {
      // Each file sent shows the publication is going on, so a slow one is not taken for stuck
      alive: () => this.markAlive(job),
    });

    // The site has the story now. Everything after this is bookkeeping: what the site gave back is
    // kept at once, and the job is only done once the story's status has followed.
    await this.publications.update(job.id, {
      reference: item.reference,
      url: item.url,
      contentHash: this.builder.fingerprint(publishable),
      publishedAt: new Date(),
    });
    const note = await this.recordOutcome(job, () =>
      this.stories.markPublished(story.id, this.callerOf(job)),
    );
    await this.publications.update(job.id, {
      state: 'done',
      lastError: note,
      finishedAt: new Date(),
    });
    // Whoever sent the claim in hears of it the first time it is published. Email never decides
    // whether a story is published, so a failure here is only logged.
    if (story.status === 'final_approval') {
      try {
        await this.submitters.storyPublished(story, item.url);
      } catch (error) {
        this.logger.warn(
          `${story.storyId}: the submitters were not told: ${(error as Error).message}`,
        );
      }
    }
  }

  private async takeOff(job: Publication, story: Story): Promise<void> {
    if (story.archivedAt || story.status !== 'published') {
      throw new PublishingError(
        `The story is ${statusLabel(story.status)}, so there is nothing to take off the site`,
        false,
      );
    }
    if (!job.reference) {
      throw new PublishingError(
        'The story has no published item to take off the site',
        false,
      );
    }
    await this.publisher.unpublish(job.reference, job.remark ?? '');
    // The reference is kept: publishing the story again brings the same item back
    const note = await this.recordOutcome(job, () =>
      this.stories.markUnpublished(
        story.id,
        job.remark ?? 'Taken off the site',
        this.callerOf(job),
      ),
    );
    await this.publications.update(job.id, {
      state: 'done',
      lastError: note,
      finishedAt: new Date(),
    });
  }

  /**
   * Changes the story's status to match what the site now shows. If the story was moved in the
   * meantime and no longer fits, that is noted rather than undone: the site is the fact. Gives the
   * note to keep with the publication, or null when the status followed.
   */
  private async recordOutcome(
    job: Publication,
    change: () => Promise<unknown>,
  ): Promise<string | null> {
    try {
      await change();
      return null;
    } catch (error) {
      const note = `The site was updated but the story's status could not follow: ${(error as Error).message}`;
      this.logger.warn(`${job.storyId}: ${note}`);
      return note.slice(0, MAX_ERROR_LENGTH);
    }
  }

  private async fail(job: Publication, error: unknown): Promise<void> {
    const retryable = error instanceof PublishingError ? error.retryable : true;
    const message = (
      error instanceof Error ? error.message : String(error)
    ).slice(0, MAX_ERROR_LENGTH);
    const { maxAttempts } = this.config.get('publishing', { infer: true });
    const giveUp = !retryable || job.attempts >= maxAttempts;

    // The files already sent stay known, so that the next attempt (or a retry) does not send them again
    const sentSoFar =
      error instanceof PublishingError && error.reference
        ? { reference: error.reference }
        : {};

    // Only while it is still this attempt's: a job that was taken for stuck and finished by another instance stays as it is
    const mine = { id: job.id, state: 'working' };
    if (giveUp) {
      await this.publications.update(mine, {
        ...sentSoFar,
        state: 'failed',
        lastError: message,
        finishedAt: new Date(),
      });
      this.logger.error(`Giving up publishing ${job.storyId}: ${message}`);
      await this.audit.record({
        by: this.callerOf(job),
        action: 'story.publication_failed',
        entityType: 'story',
        entityId: job.storyId,
        changes: {
          request: job.action,
          attempts: job.attempts,
          error: message,
        },
      });
      return;
    }

    const delay =
      RETRY_DELAYS_SECONDS[
        Math.min(job.attempts, RETRY_DELAYS_SECONDS.length) - 1
      ];
    await this.publications.update(mine, {
      ...sentSoFar,
      state: 'queued',
      lastError: message,
      nextAttemptAt: new Date(Date.now() + delay * 1000),
    });
    this.logger.warn(
      `Publishing ${job.storyId} failed (attempt ${job.attempts}), trying again in ${delay} seconds: ${message}`,
    );
  }

  // ---------------------------------------------------------------- helpers

  private async enqueue(
    story: Story,
    action: PublicationAction,
    remark: string | null,
    by: Caller,
  ): Promise<void> {
    try {
      await this.publications.manager.transaction(async (manager) => {
        const existing = await manager.findOne(Publication, {
          where: { storyId: story.id },
          lock: { mode: 'pessimistic_write' },
        });
        if (existing?.state === 'queued' || existing?.state === 'working') {
          throw this.inProgress();
        }
        const publication =
          existing ?? manager.create(Publication, { storyId: story.id });
        Object.assign(publication, {
          action,
          state: 'queued',
          remark,
          attempts: 0,
          lastError: null,
          nextAttemptAt: new Date(),
          requestedById: by.user.id,
          requestedByName: by.user.name,
          requestedByEmail: by.user.email,
          requestedIp: by.ip,
          requestedAt: new Date(),
          startedAt: null,
          finishedAt: null,
        });
        await manager.save(publication);
        await this.audit.record(
          {
            by,
            action: 'story.publication_requested',
            entityType: 'story',
            entityId: story.id,
            reason: remark,
            changes: { storyId: story.storyId, request: action },
          },
          manager,
        );
      });
    } catch (error) {
      // Two requests for a story that was never sent, at the same moment: the second finds the row
      if (isUniqueViolation(error)) throw this.inProgress();
      throw error;
    }
    this.kick();
  }

  private inProgress(): ConflictException {
    return new ConflictException(
      'A publication for this story is already in progress',
    );
  }

  private assertConfigured(): void {
    if (!this.publisher.isConfigured()) {
      throw new BadRequestException(
        'Publishing to the site is not set up for this deployment',
      );
    }
  }

  private assertNotArchived(story: Story): void {
    if (story.archivedAt) {
      throw new ConflictException(
        `${story.storyId} is archived. Restore it first`,
      );
    }
  }

  /** The person who asked, for the audit log: the worker has no session of its own. */
  private callerOf(job: Publication): Caller | null {
    if (!job.requestedById) return null;
    return {
      user: {
        id: job.requestedById,
        name: job.requestedByName ?? '',
        email: job.requestedByEmail ?? '',
        roleId: '',
        roleName: '',
        permissions: [],
        mustChangePassword: false,
      },
      ip: job.requestedIp ?? 'worker',
    };
  }
}
