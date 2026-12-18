import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { Caller } from '../common/caller';
import { Publication, Story } from '@iverify/backoffice-db';
import { PublishingError } from './content-publisher';
import {
  PublicationsService,
  RETRY_DELAYS_SECONDS,
} from './publications.service';

const STORY = '11111111-1111-4111-8111-111111111111';
const USER = '22222222-2222-4222-8222-222222222222';

const story = (overrides: Partial<Story> = {}): Story =>
  ({
    id: STORY,
    storyId: 'STORY-2026-001',
    title: 'Water safety',
    claim: 'The tap water is unsafe',
    subtitle: 'What the evidence shows',
    ratingJustification: 'Because',
    verdictId: '33333333-3333-4333-8333-333333333333',
    status: 'final_approval',
    archivedAt: null,
    ...overrides,
  }) as Story;

const by: Caller = {
  user: {
    id: USER,
    email: 'sup@example.org',
    name: 'Sam Supervisor',
    roleId: 'r',
    roleName: 'Supervisor',
    permissions: ['story.publish'],
    mustChangePassword: false,
  },
  ip: '203.0.113.7',
};

const job = (overrides: Partial<Publication> = {}): Publication =>
  ({
    id: 'job-1',
    storyId: STORY,
    action: 'publish',
    state: 'working',
    reference: null,
    url: null,
    remark: null,
    attempts: 1,
    requestedById: USER,
    requestedByName: 'Sam Supervisor',
    requestedByEmail: 'sup@example.org',
    requestedIp: '203.0.113.7',
    ...overrides,
  }) as Publication;

describe('PublicationsService', () => {
  let stored: Story;
  let existing: Publication | null;
  let claims: (Publication | null)[];
  let repo: Record<string, jest.Mock | object>;
  let manager: Record<string, jest.Mock>;
  let stories: Record<string, jest.Mock>;
  let builder: Record<string, jest.Mock>;
  let publisher: Record<string, jest.Mock>;
  let audit: { record: jest.Mock };
  let submitters: { storyPublished: jest.Mock };
  let service: PublicationsService;

  const updates = () => (repo.update as jest.Mock).mock.calls.map((c) => c[1]);
  const lastUpdate = () => updates().at(-1);

  beforeEach(() => {
    stored = story();
    existing = null;
    claims = [];
    manager = {
      findOne: jest.fn(() => Promise.resolve(existing)),
      create: jest.fn((_e: unknown, data: object) => ({ ...data })),
      save: jest.fn((row: object) => Promise.resolve(row)),
    };
    repo = {
      findOne: jest.fn(() => Promise.resolve(existing)),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      create: jest.fn((row: object) => ({ ...row })),
      // the claim query and the recovery query
      query: jest.fn(async (sql: string) =>
        sql.includes('RETURNING')
          ? claims.shift()
            ? [claims.at(0) ?? job()]
            : []
          : [],
      ),
      manager: {
        ...manager,
        transaction: jest.fn((work: (m: object) => unknown) => work(manager)),
      },
    };
    stories = {
      get: jest.fn(() => Promise.resolve({ story: stored })),
      assertFinalCheckDone: jest.fn().mockResolvedValue(undefined),
      assertMayHandleStory: jest.fn(),
      markPublished: jest.fn().mockResolvedValue({}),
      markUnpublished: jest.fn().mockResolvedValue({}),
    };
    builder = {
      build: jest.fn(async (s: Story) => ({
        storyId: s.storyId,
        title: s.title,
      })),
      fingerprint: jest.fn().mockReturnValue('fingerprint-1'),
    };
    publisher = {
      isConfigured: jest.fn().mockReturnValue(true),
      publish: jest
        .fn()
        .mockResolvedValue({ reference: 'ref-1', url: 'https://site/p/1' }),
      unpublish: jest.fn().mockResolvedValue(undefined),
    };
    audit = { record: jest.fn() };
    submitters = { storyPublished: jest.fn().mockResolvedValue(1) };
    service = new PublicationsService(
      repo as never,
      stories as never,
      builder as never,
      publisher as never,
      submitters as never,
      audit as never,
      {
        get: () => ({ language: 'en', pollSeconds: 5, maxAttempts: 3 }),
      } as never,
    );
    jest.spyOn(service, 'kick').mockImplementation(() => undefined);
  });

  /** Makes the next claim return this job, and the one after that nothing. */
  const withJob = (j: Publication) => {
    let given = false;
    (repo.query as jest.Mock).mockImplementation(async (sql: string) => {
      if (!sql.includes('RETURNING')) return [];
      if (given) return [];
      given = true;
      return [j];
    });
  };

  describe('a story flagged as Sensitive', () => {
    it('is only published, taken off, retried or have its senders emailed again by someone the stories service allows', async () => {
      stories.assertMayHandleStory.mockImplementation(() => {
        throw new ForbiddenException('flagged as Sensitive');
      });
      await expect(service.requestPublish(STORY, by)).rejects.toThrow(
        /flagged as Sensitive/,
      );
      await expect(
        service.requestUnpublish(STORY, 'Wrong', by),
      ).rejects.toThrow(/flagged as Sensitive/);
      await expect(service.retry(STORY, by)).rejects.toThrow(
        /flagged as Sensitive/,
      );
      await expect(service.resendSubmitterEmails(STORY, by)).rejects.toThrow(
        /flagged as Sensitive/,
      );
      expect(stories.assertMayHandleStory).toHaveBeenCalledWith(
        stored,
        by.user,
      );
      expect(manager.save).not.toHaveBeenCalled();
    });
  });

  describe('asking to publish', () => {
    it('does not queue the story until the final quality check is done', async () => {
      stories.assertFinalCheckDone.mockRejectedValue(
        new BadRequestException('Tick every item of the final quality check'),
      );
      await expect(service.requestPublish(STORY, by)).rejects.toThrow(
        /final quality check/,
      );
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('queues the story and credits the person', async () => {
      await service.requestPublish('STORY-2026-001', by);

      const saved = manager.save.mock.calls[0][0];
      expect(saved).toMatchObject({
        storyId: STORY,
        action: 'publish',
        state: 'queued',
        attempts: 0,
        remark: null,
        requestedById: USER,
        requestedByName: 'Sam Supervisor',
        requestedByEmail: 'sup@example.org',
        requestedIp: '203.0.113.7',
      });
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        action: 'story.publication_requested',
        entityId: STORY,
        changes: { request: 'publish' },
      });
      expect(audit.record.mock.calls[0][1]).toBe(manager);
      expect(service.kick).toHaveBeenCalled();
    });

    it('reuses the row of a story that was sent before, keeping what the site gave', async () => {
      existing = job({
        state: 'done',
        action: 'unpublish',
        reference: 'ref-old',
        attempts: 2,
      });
      await service.requestPublish(STORY, by);
      const saved = manager.save.mock.calls[0][0];
      expect(saved).toMatchObject({
        reference: 'ref-old',
        action: 'publish',
        state: 'queued',
        attempts: 0,
      });
    });

    it('lets a Published story be sent again to update the site', async () => {
      stored = story({ status: 'published' });
      await expect(service.requestPublish(STORY, by)).resolves.toBeDefined();
    });

    it.each([
      ['final_approval', 'Set the verdict before publishing'],
      [
        'published',
        'Set the verdict before sending the story again: unpublish',
      ],
    ])(
      'refuses a story without a verdict that is %s, sent for the first time or again',
      async (status, message) => {
        stored = story({ status, verdictId: null });
        await expect(service.requestPublish(STORY, by)).rejects.toThrow(
          message,
        );
        expect(manager.save).not.toHaveBeenCalled();
      },
    );

    it.each(['pending', 'in_progress', 'ready_for_review', 'unpublished'])(
      'refuses a story that is %s',
      async (status) => {
        stored = story({ status });
        await expect(service.requestPublish(STORY, by)).rejects.toThrow(
          /has to be in final approval/,
        );
        expect(manager.save).not.toHaveBeenCalled();
      },
    );

    it('refuses an archived story and a report that is not complete', async () => {
      stored = story({ archivedAt: new Date() });
      await expect(service.requestPublish(STORY, by)).rejects.toThrow(
        /archived/,
      );
      stored = story({ claim: ' ', ratingJustification: '' });
      await expect(service.requestPublish(STORY, by)).rejects.toThrow(
        'Fill in the following before publishing: claim, rating justification',
      );
    });

    it('refuses when the deployment has no site to publish to', async () => {
      publisher.isConfigured.mockReturnValue(false);
      await expect(service.requestPublish(STORY, by)).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.requestPublish(STORY, by)).rejects.toThrow(
        /not set up/,
      );
    });

    it.each(['queued', 'working'])(
      'refuses while a publication is %s',
      async (state) => {
        existing = job({ state });
        await expect(service.requestPublish(STORY, by)).rejects.toThrow(
          ConflictException,
        );
        expect(manager.save).not.toHaveBeenCalled();
      },
    );

    it('answers two requests at the same moment with a conflict for the second', async () => {
      manager.save.mockRejectedValue({ driverError: { code: '23505' } });
      await expect(service.requestPublish(STORY, by)).rejects.toThrow(
        /already in progress/,
      );
    });

    it('passes on other database errors', async () => {
      manager.save.mockRejectedValue(new Error('disk full'));
      await expect(service.requestPublish(STORY, by)).rejects.toThrow(
        'disk full',
      );
    });
  });

  describe('asking to take a story off', () => {
    beforeEach(() => {
      stored = story({ status: 'published' });
    });

    it('queues it with the remark, which is required', async () => {
      await expect(service.requestUnpublish(STORY, '  ', by)).rejects.toThrow(
        /remark is required/,
      );
      await service.requestUnpublish(STORY, ' Source retracted ', by);
      expect(manager.save.mock.calls[0][0]).toMatchObject({
        action: 'unpublish',
        state: 'queued',
        remark: 'Source retracted',
      });
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        reason: 'Source retracted',
        changes: { request: 'unpublish' },
      });
    });

    it('refuses a story that is not Published', async () => {
      stored = story({ status: 'final_approval' });
      await expect(service.requestUnpublish(STORY, 'why', by)).rejects.toThrow(
        /nothing to take off the site/,
      );
    });
  });

  describe('trying again', () => {
    it('puts a publication that gave up back in the queue with a fresh count', async () => {
      existing = job({ state: 'failed', action: 'publish', attempts: 3 });
      await service.retry(STORY, by);
      expect(repo.update).toHaveBeenCalledWith(
        { id: 'job-1', state: 'failed' },
        expect.objectContaining({
          state: 'queued',
          attempts: 0,
          lastError: null,
        }),
      );
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        changes: { request: 'publish', retry: true },
      });
      expect(service.kick).toHaveBeenCalled();
    });

    it('will not put a publication back that would be refused for having no verdict', async () => {
      stored = story({ verdictId: null });
      existing = job({ state: 'failed', action: 'publish' });
      await expect(service.retry(STORY, by)).rejects.toThrow(
        /Set the verdict before publishing/,
      );
      expect(repo.update).not.toHaveBeenCalled();
    });

    it('lets a failed take-off be retried whatever the verdict when caller has story.unpublish', async () => {
      stored = story({ verdictId: null, status: 'published' });
      existing = job({ state: 'failed', action: 'unpublish' });
      const admin = {
        ...by,
        user: { ...by.user, permissions: ['story.unpublish' as const] },
      };
      await service.retry(STORY, admin);
      expect(repo.update).toHaveBeenCalledWith(
        { id: 'job-1', state: 'failed' },
        expect.objectContaining({ state: 'queued' }),
      );
    });

    it('refuses retrying a failed take-off without story.unpublish', async () => {
      stored = story({ verdictId: null, status: 'published' });
      existing = job({ state: 'failed', action: 'unpublish' });
      await expect(service.retry(STORY, by)).rejects.toThrow(
        /story\.unpublish/,
      );
      expect(repo.update).not.toHaveBeenCalled();
    });

    it('only does so for a publication that failed', async () => {
      for (const state of ['queued', 'working', 'done']) {
        existing = job({ state });
        await expect(service.retry(STORY, by)).rejects.toThrow(
          /no failed publication/,
        );
      }
      existing = null;
      await expect(service.retry(STORY, by)).rejects.toThrow(
        /no failed publication/,
      );
    });
  });

  describe('emailing the senders again', () => {
    it('emails those not told yet, with the address the site gave, and notes who asked', async () => {
      stored = story({ status: 'published' });
      existing = job({
        state: 'done',
        action: 'publish',
        url: 'https://site/p/1',
      });
      await service.resendSubmitterEmails(STORY, by);
      expect(submitters.storyPublished).toHaveBeenCalledWith(
        stored,
        'https://site/p/1',
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          by,
          action: 'story.submitters_resend_requested',
          entityId: stored.id,
        }),
      );
    });

    it('is for a published story only', async () => {
      existing = job({ state: 'done', action: 'publish', url: 'https://x/1' });
      for (const status of ['final_approval', 'unpublished', 'in_progress']) {
        stored = story({ status });
        await expect(service.resendSubmitterEmails(STORY, by)).rejects.toThrow(
          /Only a published story/,
        );
      }
      stored = story({ status: 'published', archivedAt: new Date() });
      await expect(service.resendSubmitterEmails(STORY, by)).rejects.toThrow(
        /Only a published story/,
      );
      expect(submitters.storyPublished).not.toHaveBeenCalled();
    });

    it('needs the address of the published page to point the senders to', async () => {
      stored = story({ status: 'published' });
      for (const j of [
        null,
        job({ state: 'failed', action: 'publish', url: null }),
        job({ state: 'done', action: 'unpublish', url: 'https://x/1' }),
        job({ state: 'done', action: 'publish', url: null }),
      ]) {
        existing = j;
        await expect(service.resendSubmitterEmails(STORY, by)).rejects.toThrow(
          /no address on the site/,
        );
      }
      expect(submitters.storyPublished).not.toHaveBeenCalled();
    });
  });

  describe('the worker: publishing', () => {
    it('sends the publishing fields and remembers what the site gave back', async () => {
      withJob(job({ reference: 'ref-old' }));
      await service.work();

      expect(builder.build).toHaveBeenCalledWith(stored);
      expect(publisher.publish).toHaveBeenCalledWith(
        expect.objectContaining({ storyId: 'STORY-2026-001' }),
        'ref-old',
        { alive: expect.any(Function) },
      );
      // What the site gave back is kept first, and the job is done once the story has followed
      const kept = Object.assign({}, ...updates());
      expect(kept).toMatchObject({
        state: 'done',
        reference: 'ref-1',
        url: 'https://site/p/1',
        contentHash: 'fingerprint-1',
        lastError: null,
      });
      expect(kept.publishedAt).toBeInstanceOf(Date);
      expect(updates()[0]).not.toHaveProperty('state');
      expect(lastUpdate()).toMatchObject({ state: 'done' });
    });

    it('tells the people who sent the claim in, with the address of the post, the first time', async () => {
      stored = story({ status: 'final_approval' });
      withJob(job());
      await service.work();
      expect(submitters.storyPublished).toHaveBeenCalledWith(
        stored,
        'https://site/p/1',
      );
    });

    it('does not tell them again when a published story is sent again', async () => {
      stored = story({ status: 'published' });
      withJob(job());
      await service.work();
      expect(submitters.storyPublished).not.toHaveBeenCalled();
    });

    it('is still published when telling them fails', async () => {
      stored = story({ status: 'final_approval' });
      submitters.storyPublished.mockRejectedValue(new Error('mail is down'));
      withJob(job());
      await service.work();
      expect(stories.markPublished).toHaveBeenCalled();
      expect(lastUpdate()).toMatchObject({ state: 'done' });
    });

    it('is not done until the story has followed the site', async () => {
      withJob(job());
      stories.markPublished.mockImplementation(async () => {
        expect(updates().some((u) => u.state === 'done')).toBe(false);
        return {};
      });
      await service.work();
      expect(lastUpdate()).toMatchObject({ state: 'done' });
    });

    it('then marks the story Published, crediting the person who asked', async () => {
      withJob(job());
      await service.work();
      expect(stories.markPublished).toHaveBeenCalledWith(
        STORY,
        expect.objectContaining({
          user: expect.objectContaining({ id: USER, name: 'Sam Supervisor' }),
          ip: '203.0.113.7',
        }),
      );
    });

    it('knows nothing about the site: it hands over fields and a reference, nothing else', async () => {
      withJob(job());
      await service.work();
      const [fields, previous] = publisher.publish.mock.calls[0];
      expect(Object.keys(fields)).toEqual(['storyId', 'title']);
      expect(previous).toBeNull();
    });

    it('does nothing when no site is set up, and does not even look for work', async () => {
      publisher.isConfigured.mockReturnValue(false);
      await service.work();
      expect(repo.query).not.toHaveBeenCalled();
    });

    it('works through the queue until it is empty, one at a time', async () => {
      const jobs = [job({ id: 'a' }), job({ id: 'b' }), job({ id: 'c' })];
      (repo.query as jest.Mock).mockImplementation(async (sql: string) =>
        sql.includes('RETURNING') ? (jobs.length ? [jobs.shift()] : []) : [],
      );
      await service.work();
      expect(publisher.publish).toHaveBeenCalledTimes(3);
    });

    it('does not start a second run while one is going', async () => {
      let release: () => void = () => undefined;
      publisher.publish.mockImplementation(
        () =>
          new Promise(
            (resolve) =>
              (release = () => resolve({ reference: 'r', url: null })),
          ),
      );
      withJob(job());
      const first = service.work();
      await new Promise((resolve) => setImmediate(resolve));
      await service.work();
      expect(publisher.publish).toHaveBeenCalledTimes(1);
      release();
      await first;
    });

    it('also reads a claim answered in the [rows, count] shape', async () => {
      let given = false;
      (repo.query as jest.Mock).mockImplementation(async (sql: string) => {
        if (!sql.includes('RETURNING') || given) return [];
        given = true;
        return [[job()], 1];
      });
      await service.work();
      expect(publisher.publish).toHaveBeenCalledTimes(1);
    });

    it('picks up a job the worker took and never finished', async () => {
      await service.work();
      const sql = (repo.query as jest.Mock).mock.calls[0][0] as string;
      expect(sql).toContain(`"state" = 'working'`);
      expect(sql).toContain(`SET "state" = 'queued'`);
    });

    it('notes, without undoing the site, a story that could not follow in status', async () => {
      stories.markPublished.mockRejectedValue(
        new Error('The story is pending, not final approval'),
      );
      withJob(job());
      await service.work();
      expect(updates().some((u) => u.state === 'done')).toBe(true);
      expect(updates().some((u) => u.state === 'failed')).toBe(false);
      expect(lastUpdate().lastError).toMatch(/status could not follow/);
    });

    it('gives up at once, without calling the site, for a request queued before the verdict was required', async () => {
      stored = story({ verdictId: null });
      withJob(job());
      await service.work();
      expect(publisher.publish).not.toHaveBeenCalled();
      expect(lastUpdate()).toMatchObject({ state: 'failed' });
      expect(lastUpdate().lastError).toMatch(
        /Set the verdict before publishing/,
      );
    });

    it('shows it is going on each time the site is given a file, so a long upload is not taken for a stuck one', async () => {
      publisher.publish.mockImplementation(
        async (
          _story: unknown,
          _previous: unknown,
          progress: { alive: () => Promise<void> },
        ) => {
          await progress.alive();
          await progress.alive();
          return { reference: 'ref-1', url: 'https://site/p/1' };
        },
      );
      withJob(job());
      await service.work();
      const beats = (repo.update as jest.Mock).mock.calls.filter(
        ([where]) => where?.state === 'working',
      );
      expect(beats).toHaveLength(2);
      expect(beats[0][1].startedAt).toBeInstanceOf(Date);
    });

    it('gives up at once, without calling the site, when the story is no longer ready', async () => {
      stored = story({ status: 'pending' });
      withJob(job());
      await service.work();
      expect(publisher.publish).not.toHaveBeenCalled();
      expect(lastUpdate()).toMatchObject({ state: 'failed' });
      expect(lastUpdate().lastError).toMatch(
        /pending, so it cannot be published/,
      );
    });
  });

  describe('the worker: when the site fails', () => {
    it.each([
      [1, RETRY_DELAYS_SECONDS[0]],
      [2, RETRY_DELAYS_SECONDS[1]],
    ])(
      'tries again after attempt %i in %i seconds, with the reason kept',
      async (attempts, delay) => {
        publisher.publish.mockRejectedValue(
          new PublishingError('Site is busy', true),
        );
        withJob(job({ attempts }));
        const before = Date.now();
        await service.work();

        expect(lastUpdate()).toMatchObject({
          state: 'queued',
          lastError: 'Site is busy',
        });
        const wait = lastUpdate().nextAttemptAt.getTime() - before;
        expect(wait).toBeGreaterThanOrEqual(delay * 1000 - 50);
        expect(wait).toBeLessThan(delay * 1000 + 2000);
        expect(audit.record).not.toHaveBeenCalled();
      },
    );

    it('keeps the files already sent when an attempt fails, to try again from there', async () => {
      const failure = new PublishingError('Site is busy', true);
      failure.reference = '{"evidence":{"a":{"mediaId":7}}}';
      publisher.publish.mockRejectedValue(failure);
      withJob(job({ attempts: 1, reference: 'old' }));
      await service.work();
      expect(lastUpdate()).toMatchObject({
        state: 'queued',
        reference: '{"evidence":{"a":{"mediaId":7}}}',
      });
    });

    it('keeps them also when it gives up, so that a retry does not send them again', async () => {
      const failure = new PublishingError('Not allowed', false);
      failure.reference = '{"postId":5,"evidence":{"a":{"mediaId":7}}}';
      publisher.publish.mockRejectedValue(failure);
      withJob(job({ attempts: 1 }));
      await service.work();
      expect(lastUpdate()).toMatchObject({
        state: 'failed',
        reference: '{"postId":5,"evidence":{"a":{"mediaId":7}}}',
      });
    });

    it('does not touch a job that another instance finished while this attempt was taken for stuck', async () => {
      publisher.publish.mockRejectedValue(new PublishingError('busy', true));
      withJob(job({ attempts: 1 }));
      await service.work();
      // only a row that is still working is updated
      const failureUpdate = (repo.update as jest.Mock).mock.calls.find(
        ([, values]) => values.state === 'queued',
      );
      expect(failureUpdate?.[0]).toEqual({ id: 'job-1', state: 'working' });
    });

    it('leaves the reference alone when the failure brings none', async () => {
      publisher.publish.mockRejectedValue(new PublishingError('busy', true));
      withJob(job({ attempts: 1, reference: 'old' }));
      await service.work();
      expect(lastUpdate()).not.toHaveProperty('reference');
    });

    it('gives up after the last attempt and says so in the audit log', async () => {
      publisher.publish.mockRejectedValue(
        new PublishingError('Site is down', true),
      );
      withJob(job({ attempts: 3 }));
      await service.work();

      expect(lastUpdate()).toMatchObject({
        state: 'failed',
        lastError: 'Site is down',
      });
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        action: 'story.publication_failed',
        entityId: STORY,
        changes: { request: 'publish', attempts: 3, error: 'Site is down' },
      });
    });

    it('does not retry what retrying cannot fix', async () => {
      publisher.publish.mockRejectedValue(
        new PublishingError('Not allowed', false),
      );
      withJob(job({ attempts: 1 }));
      await service.work();
      expect(lastUpdate()).toMatchObject({
        state: 'failed',
        lastError: 'Not allowed',
      });
    });

    it('retries an unexpected error too, since it may be a passing fault', async () => {
      publisher.publish.mockRejectedValue(new Error('connection reset'));
      withJob(job({ attempts: 1 }));
      await service.work();
      expect(lastUpdate()).toMatchObject({
        state: 'queued',
        lastError: 'connection reset',
      });
    });

    it('keeps the error to a sensible length', async () => {
      publisher.publish.mockRejectedValue(
        new PublishingError('x'.repeat(5000), false),
      );
      withJob(job());
      await service.work();
      expect(lastUpdate().lastError).toHaveLength(1000);
    });

    it('keeps going with the next job after one fails', async () => {
      publisher.publish
        .mockRejectedValueOnce(new PublishingError('no', false))
        .mockResolvedValueOnce({ reference: 'r2', url: null });
      const jobs = [job({ id: 'a' }), job({ id: 'b' })];
      (repo.query as jest.Mock).mockImplementation(async (sql: string) =>
        sql.includes('RETURNING') ? (jobs.length ? [jobs.shift()] : []) : [],
      );
      await service.work();
      expect(publisher.publish).toHaveBeenCalledTimes(2);
      expect(updates().map((u) => u.state)).toEqual(
        expect.arrayContaining(['failed', 'done']),
      );
    });
  });

  describe('the worker: taking a story off', () => {
    beforeEach(() => {
      stored = story({ status: 'published' });
    });

    it('asks the bridge to take the item down by its reference and marks the story Unpublished', async () => {
      withJob(
        job({
          action: 'unpublish',
          reference: 'ref-1',
          remark: 'Source retracted',
        }),
      );
      await service.work();

      expect(publisher.unpublish).toHaveBeenCalledWith(
        'ref-1',
        'Source retracted',
      );
      expect(lastUpdate()).toMatchObject({ state: 'done', lastError: null });
      expect(lastUpdate().reference).toBeUndefined();
      expect(stories.markUnpublished).toHaveBeenCalledWith(
        STORY,
        'Source retracted',
        expect.objectContaining({ ip: '203.0.113.7' }),
      );
    });

    it('fails for good when there is no item to take down, or the story is not Published', async () => {
      withJob(job({ action: 'unpublish', reference: null }));
      await service.work();
      expect(lastUpdate()).toMatchObject({ state: 'failed' });
      expect(publisher.unpublish).not.toHaveBeenCalled();

      stored = story({ status: 'final_approval' });
      withJob(job({ action: 'unpublish', reference: 'ref-1' }));
      await service.work();
      expect(lastUpdate().lastError).toMatch(/nothing to take off the site/);
    });

    it('retries when the site cannot be reached', async () => {
      publisher.unpublish.mockRejectedValue(
        new PublishingError('unreachable', true),
      );
      withJob(job({ action: 'unpublish', reference: 'ref-1' }));
      await service.work();
      expect(lastUpdate()).toMatchObject({ state: 'queued' });
    });
  });

  describe('looking things up', () => {
    it('finds the publication of a story', async () => {
      existing = job();
      await expect(service.findForStory(STORY)).resolves.toBe(existing);
      expect(repo.findOne).toHaveBeenCalledWith({ where: { storyId: STORY } });
    });

    it('says whether the story still reads as it did when it was sent', async () => {
      existing = job({ contentHash: 'fingerprint-1' });
      await expect(service.isUpToDate(stored, existing)).resolves.toBe(true);
      builder.fingerprint.mockReturnValue('fingerprint-2');
      await expect(service.isUpToDate(stored, existing)).resolves.toBe(false);
    });

    it('reports the language and whether a site is set up', () => {
      expect(service.language).toBe('en');
      expect(service.isConfigured()).toBe(true);
      publisher.isConfigured.mockReturnValue(false);
      expect(service.isConfigured()).toBe(false);
    });
  });
});
