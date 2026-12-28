import { QueryFailedError } from 'typeorm';
import { Caller } from '../common/caller';
import { StoryImportOutcome, StoryImportService } from './story-import.service';
import type { ImportStoryInput } from './story-import.types';

const by = { user: { id: 'admin', name: 'Admin' }, ip: '1.1.1.1' } as Caller;

const item = (overrides: Partial<ImportStoryInput> = {}): ImportStoryInput => ({
  checkId: 1001,
  createdAt: new Date('2025-03-10T08:00:00Z'),
  title: 'Water safety',
  status: 'published',
  ...overrides,
});

describe('StoryImportService', () => {
  let existing: { checkId: number; storyId: string }[];
  let saved: Record<string, unknown>[];
  let repo: { find: jest.Mock; manager: { transaction: jest.Mock } };
  let manager: { create: jest.Mock; save: jest.Mock };
  let verdicts: { list: jest.Mock };
  let categories: { list: jest.Mock };
  let users: { findByEmail: jest.Mock };
  let media: { importStoryPicture: jest.Mock };
  let counters: { next: jest.Mock };
  let audit: { record: jest.Mock };
  let service: StoryImportService;
  let language: string;

  beforeEach(() => {
    existing = [];
    saved = [];
    language = 'en';
    manager = {
      create: jest.fn((_entity, data) => data),
      save: jest.fn(async (data) => {
        saved.push(data);
        return { ...data, id: `uuid-${saved.length}` };
      }),
    };
    repo = {
      find: jest.fn(async () => existing),
      manager: {
        transaction: jest.fn((run: (m: unknown) => Promise<unknown>) =>
          run(manager),
        ),
      },
    };
    verdicts = {
      list: jest.fn(async (lang: string) =>
        lang === 'fr'
          ? [{ name: 'Faux', verdict: { id: 'v-false' } }]
          : [
              { name: 'False', verdict: { id: 'v-false' } },
              { name: 'True', verdict: { id: 'v-true' } },
            ],
      ),
    };
    categories = {
      list: jest.fn(async () => [
        { name: 'Politics', category: { id: 'c-politics' } },
      ]),
    };
    users = {
      findByEmail: jest.fn(async (email: string) =>
        email === 'fiona@example.org' ? { id: 'u-fiona' } : null,
      ),
    };
    media = { importStoryPicture: jest.fn().mockResolvedValue(null) };
    let n = 0;
    counters = { next: jest.fn(async () => ++n) };
    audit = { record: jest.fn().mockResolvedValue(undefined) };
    service = new StoryImportService(
      repo as never,
      verdicts as never,
      categories as never,
      users as never,
      media as never,
      counters as never,
      audit as never,
      { get: () => ({ language }) } as never,
    );
  });

  const run = (
    items: ImportStoryInput[],
    dryRun = false,
    importImages = false,
  ) => service.import(items, dryRun, by, importImages);

  describe('adding a story', () => {
    it('creates it with the check ID, the original creation date and everything that was sent', async () => {
      const [result] = await run([
        item({
          description: ' As submitted ',
          claim: 'The tap water is unsafe',
          subtitle: 'Mostly false',
          ratingJustification: 'Tests show none',
          evidenceAndReferences: '- [Report](https://example.org)',
          tags: ['Water', 'water', ' Health '],
          verdict: 'false',
          category: 'POLITICS',
          assigneeEmail: 'Fiona@Example.org',
          sourceStatus: 'False',
        }),
      ]);

      expect(result).toEqual({
        checkId: 1001,
        outcome: StoryImportOutcome.CREATED,
        storyId: 'STORY-2025-001',
        message: null,
        warnings: [],
      });
      expect(saved[0]).toMatchObject({
        storyId: 'STORY-2025-001',
        checkId: 1001,
        title: 'Water safety',
        description: 'As submitted',
        claim: 'The tap water is unsafe',
        subtitle: 'Mostly false',
        tags: ['water', 'health'],
        status: 'published',
        verdictId: 'v-false',
        categoryId: 'c-politics',
        assigneeId: 'u-fiona',
        createdAt: new Date('2025-03-10T08:00:00Z'),
        updatedAt: new Date('2025-03-10T08:00:00Z'),
        submittedAt: new Date('2025-03-10T08:00:00Z'),
      });
    });

    it('numbers the story within the year it was created, not the current one', async () => {
      await run([item({ createdAt: new Date('2023-12-31T23:00:00Z') })]);
      expect(counters.next).toHaveBeenCalledWith('story-2023', manager);
    });

    it('imports the oldest first, so the numbers follow the order they were created, and answers in the order sent', async () => {
      const results = await run([
        item({ checkId: 3, createdAt: new Date('2025-03-03T00:00:00Z') }),
        item({ checkId: 1, createdAt: new Date('2025-03-01T00:00:00Z') }),
        item({ checkId: 2, createdAt: new Date('2025-03-02T00:00:00Z') }),
      ]);
      expect(results.map((r) => [r.checkId, r.storyId])).toEqual([
        [3, 'STORY-2025-003'],
        [1, 'STORY-2025-001'],
        [2, 'STORY-2025-002'],
      ]);
    });

    it('records in the audit log where it came from and what status Meedan had', async () => {
      await run([item({ sourceStatus: 'Misleading' })]);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          by,
          action: 'story.imported',
          entityId: 'uuid-1',
          changes: expect.objectContaining({
            checkId: 1001,
            source: 'meedan',
            sourceStatus: 'Misleading',
            status: 'published',
          }),
        }),
        manager,
      );
    });

    it('does not count a story that was never submitted as submitted', async () => {
      await run([item({ status: 'pending' })]);
      expect(saved[0].submittedAt).toBeNull();
    });
  });

  describe('the check ID verification', () => {
    it('leaves a story alone when one with the same check ID is already here, and says which', async () => {
      existing = [{ checkId: 1001, storyId: 'STORY-2025-007' }];
      const [result] = await run([item()]);
      expect(result).toMatchObject({
        outcome: StoryImportOutcome.DUPLICATE,
        storyId: 'STORY-2025-007',
        message: 'A story with this check ID is already here',
      });
      expect(saved).toHaveLength(0);
      expect(counters.next).not.toHaveBeenCalled();
    });

    it('looks all of them up in one query', async () => {
      await run([item({ checkId: 1 }), item({ checkId: 2 })]);
      expect(repo.find).toHaveBeenCalledTimes(1);
    });

    it('imports the new ones and skips the known ones in the same request', async () => {
      existing = [{ checkId: 2, storyId: 'STORY-2025-002' }];
      const results = await run([item({ checkId: 1 }), item({ checkId: 2 })]);
      expect(results.map((r) => r.outcome)).toEqual([
        StoryImportOutcome.CREATED,
        StoryImportOutcome.DUPLICATE,
      ]);
    });

    it('imports a check ID repeated inside the request once', async () => {
      const results = await run([item(), item()]);
      expect(results.map((r) => r.outcome)).toEqual([
        StoryImportOutcome.CREATED,
        StoryImportOutcome.DUPLICATE,
      ]);
      expect(results[1].message).toMatch(/repeated in this request/);
      expect(saved).toHaveLength(1);
    });

    it('treats the unique index refusing the insert (another request got there first) as a duplicate', async () => {
      manager.save.mockRejectedValueOnce(
        Object.assign(new QueryFailedError('insert', [], new Error('dup')), {
          driverError: { code: '23505' },
        }),
      );
      const [result] = await run([item()]);
      expect(result.outcome).toBe(StoryImportOutcome.DUPLICATE);
    });

    it('reports another failure of the database for that story only', async () => {
      manager.save.mockRejectedValueOnce(new Error('connection lost'));
      const results = await run([
        item({ checkId: 1, createdAt: new Date('2025-01-01T00:00:00Z') }),
        item({ checkId: 2, createdAt: new Date('2025-01-02T00:00:00Z') }),
      ]);
      expect(results.map((r) => r.outcome)).toEqual([
        StoryImportOutcome.FAILED,
        StoryImportOutcome.CREATED,
      ]);
      expect(results[0].message).toContain('connection lost');
    });
  });

  describe('a dry run', () => {
    it('says what would happen and writes nothing', async () => {
      existing = [{ checkId: 2, storyId: 'STORY-2025-002' }];
      const results = await run(
        [item({ checkId: 1, verdict: 'Unknown' }), item({ checkId: 2 })],
        true,
      );
      expect(results.map((r) => r.outcome)).toEqual([
        StoryImportOutcome.WOULD_CREATE,
        StoryImportOutcome.DUPLICATE,
      ]);
      expect(results[0].warnings).toEqual(['No verdict called "Unknown"']);
      expect(saved).toHaveLength(0);
      expect(counters.next).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });
  });

  describe('what cannot be imported', () => {
    it.each([
      ['an empty title', { title: '   ' }, /title is empty/],
      [
        'a title over 300 characters',
        { title: 'x'.repeat(301) },
        /301 characters/,
      ],
      ['an unknown status', { status: 'archived' }, /not one of/],
      [
        'a claim that is too long',
        { claim: 'x'.repeat(50001) },
        /claim is 50001/,
      ],
      [
        'a check ID that is not positive',
        { checkId: 0 },
        /positive whole number/,
      ],
      [
        'a date that is not a date',
        { createdAt: new Date('nope') },
        /not a date/,
      ],
    ])('refuses %s, and says why', async (_name, overrides, message) => {
      const [result] = await run([item(overrides)]);
      expect(result.outcome).toBe(StoryImportOutcome.FAILED);
      expect(result.message).toMatch(message);
      expect(saved).toHaveLength(0);
    });

    it('does not let one bad story stop the others', async () => {
      const results = await run([
        item({ checkId: 1, title: '' }),
        item({ checkId: 2 }),
      ]);
      expect(results.map((r) => r.outcome)).toEqual([
        StoryImportOutcome.FAILED,
        StoryImportOutcome.CREATED,
      ]);
    });
  });

  describe('the pictures', () => {
    const withPicture = (overrides: Partial<ImportStoryInput> = {}) =>
      item({ imageUrl: 'https://x.org/a.png', ...overrides });

    it('does not fetch any unless asked to', async () => {
      await run([withPicture()]);
      expect(media.importStoryPicture).not.toHaveBeenCalled();
    });

    it('fetches the picture of each story that was added, naming it by the new Story ID', async () => {
      await run([withPicture()], false, true);
      expect(media.importStoryPicture).toHaveBeenCalledWith(
        { id: 'uuid-1', storyId: 'STORY-2025-001' },
        'https://x.org/a.png',
        by,
        true,
      );
    });

    it('fetches and checks, but keeps nothing, in a dry run', async () => {
      await run([withPicture()], true, true);
      expect(media.importStoryPicture).toHaveBeenCalledWith(
        expect.anything(),
        'https://x.org/a.png',
        by,
        false,
      );
    });

    it('turns a picture that cannot be had into a warning on that story and still imports it', async () => {
      media.importStoryPicture.mockResolvedValue(
        'The picture was not imported: answered 404',
      );
      const [result] = await run([withPicture()], false, true);
      expect(result.outcome).toBe(StoryImportOutcome.CREATED);
      expect(result.warnings).toEqual([
        'The picture was not imported: answered 404',
      ]);
    });

    it('leaves out stories with no picture, those already here and those that failed', async () => {
      existing = [{ checkId: 2, storyId: 'STORY-2025-009' }];
      await run(
        [
          withPicture({ checkId: 1, imageUrl: '  ' }),
          withPicture({ checkId: 2 }),
          withPicture({ checkId: 3, title: '' }),
          item({ checkId: 4 }),
        ],
        false,
        true,
      );
      expect(media.importStoryPicture).not.toHaveBeenCalled();
    });

    it('gets through any number of stories', async () => {
      const many = Array.from({ length: 10 }, (_, i) =>
        withPicture({ checkId: 100 + i }),
      );
      const results = await run(many, false, true);
      expect(
        results.every((r) => r.outcome === StoryImportOutcome.CREATED),
      ).toBe(true);
      expect(media.importStoryPicture).toHaveBeenCalledTimes(10);
    });
  });

  describe('what cannot be matched', () => {
    it('imports the story anyway, without it, and warns', async () => {
      const [result] = await run([
        item({
          verdict: 'Maybe',
          category: 'Sport',
          assigneeEmail: 'nobody@example.org',
          status: 'in_progress',
        }),
      ]);
      expect(result.outcome).toBe(StoryImportOutcome.CREATED);
      expect(result.warnings).toEqual([
        'No verdict called "Maybe"',
        'No category called "Sport"',
        'No user with the email nobody@example.org',
        'The story is not assigned to anyone',
      ]);
      expect(saved[0]).toMatchObject({
        verdictId: null,
        categoryId: null,
        assigneeId: null,
      });
    });

    it('warns about a story that is being worked on but has nobody assigned', async () => {
      const [pending] = await run([item({ checkId: 1, status: 'pending' })]);
      const [working] = await run([
        item({ checkId: 2, status: 'ready_for_review' }),
      ]);
      expect(pending.warnings).toEqual([]);
      expect(working.warnings).toEqual(['The story is not assigned to anyone']);
    });

    it('finds a verdict by its name in the language of the site too', async () => {
      language = 'fr';
      const [result] = await run([item({ verdict: 'faux' })]);
      expect(saved[0].verdictId).toBe('v-false');
      expect(result.warnings).toEqual([]);
    });

    it('does not look up verdicts, categories or users nobody asked for', async () => {
      await run([item()]);
      expect(verdicts.list).not.toHaveBeenCalled();
      expect(categories.list).not.toHaveBeenCalled();
      expect(users.findByEmail).not.toHaveBeenCalled();
    });

    it('leaves out tags that are too long or too many, and says so', async () => {
      const tags = Array.from({ length: 25 }, (_, i) => `tag${i}`);
      const [result] = await run([item({ tags: [...tags, 'x'.repeat(51)] })]);
      expect(saved[0].tags).toHaveLength(20);
      expect(result.warnings[0]).toMatch(/6 tag\(s\) were left out/);
    });
  });

  describe('the check (a dry run that says more)', () => {
    it('says what would be added, writes nothing and does not touch the audit log', async () => {
      const checks = await service.check([
        item({ checkId: 1, verdict: 'True', category: 'Politics' }),
        item({ checkId: 2, verdict: 'Half-ish', category: 'Sports' }),
      ]);
      expect(checks.map((check) => check.outcome)).toEqual([
        StoryImportOutcome.WOULD_CREATE,
        StoryImportOutcome.WOULD_CREATE,
      ]);
      expect(manager.save).not.toHaveBeenCalled();
      expect(repo.manager.transaction).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
      expect(counters.next).not.toHaveBeenCalled();
      expect(media.importStoryPicture).not.toHaveBeenCalled();
    });

    it('names the verdict and the category that have no match, and only those', async () => {
      const [found, missing, none] = await service.check([
        item({ checkId: 1, verdict: 'True', category: 'Politics' }),
        item({ checkId: 2, verdict: ' Half-ish ', category: 'Sports' }),
        item({ checkId: 3 }),
      ]);
      expect([found.unmatchedVerdict, found.unmatchedCategory]).toEqual([
        null,
        null,
      ]);
      expect([missing.unmatchedVerdict, missing.unmatchedCategory]).toEqual([
        'Half-ish',
        'Sports',
      ]);
      expect([none.unmatchedVerdict, none.unmatchedCategory]).toEqual([
        null,
        null,
      ]);
    });

    it('says which are already here and which cannot be imported', async () => {
      existing = [{ checkId: 7, storyId: 'STORY-2025-009' }];
      const [here, bad, fine] = await service.check([
        item({ checkId: 7 }),
        item({ checkId: 8, title: '   ' }),
        item({ checkId: 9 }),
      ]);
      expect(here.outcome).toBe(StoryImportOutcome.DUPLICATE);
      expect(here.storyId).toBe('STORY-2025-009');
      expect(bad.outcome).toBe(StoryImportOutcome.FAILED);
      expect(bad.message).toBe('The title is empty');
      expect(fine.outcome).toBe(StoryImportOutcome.WOULD_CREATE);
    });
  });
});
