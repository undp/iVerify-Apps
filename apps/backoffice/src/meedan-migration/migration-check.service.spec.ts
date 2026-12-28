import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { Caller } from '../common/caller';
import {
  StoryImportOutcome,
  type StoryCheckResult,
} from '../story-import/story-import.service';
import type { ImportStoryInput } from '../story-import/story-import.types';
import { MeedanError } from './meedan.client';
import type { MeedanNode, MeedanPage } from './meedan.types';
import {
  MigrationCheckService,
  type CheckInput,
  type CheckJob,
} from './migration-check.service';

const KEY = 'secret-key-123';
const by = {
  user: { id: 'u1', name: 'Ana', email: 'a@x.org' },
  ip: '1.1.1.1',
} as Caller;
const other = {
  user: { id: 'u2', name: 'Bo', email: 'b@x.org' },
  ip: '2.2.2.2',
} as Caller;

const INPUT: CheckInput = {
  workspace: 'iverify-honduras-cheki',
  apiKey: KEY,
  startDate: '2025-01-01T00:00:00.000Z',
  endDate: null,
  language: 'es-hn',
  resolvedStatus: 'final_approval',
};

const node = (
  dbid: number,
  over: {
    state?: string | null;
    status?: string;
    category?: string;
    image?: string;
    title?: string;
  } = {},
): MeedanNode => {
  const {
    state = 'published',
    status = 'VERDADERO',
    category,
    image,
    title,
  } = over;
  return {
    dbid,
    title: `Afirmación ${dbid}`,
    description: 'x',
    created_at: String(1749081600 + dbid),
    tasks: {
      edges: category
        ? [{ node: { label: 'Categoría', first_response_value: category } }]
        : [],
    },
    verification: {
      data: {
        fields: [
          { field_name: 'verification_status_status', formatted_value: status },
        ],
      },
    },
    report: state
      ? {
          data: {
            state,
            options: {
              headline: title ?? `T${dbid}`,
              ...(image ? { image } : {}),
            },
          },
        }
      : null,
  } as MeedanNode;
};

const pageOf = (
  nodes: MeedanNode[],
  more = false,
  end: string | null = null,
): MeedanPage => ({
  nodes,
  hasNextPage: more,
  endCursor: end,
  matching: 100,
});

describe('MigrationCheckService', () => {
  let meedan: { probe: jest.Mock; page: jest.Mock };
  let imports: { check: jest.Mock };
  let audit: { record: jest.Mock };
  let serverLanguage: string;
  let bucket: string | undefined;
  let service: MigrationCheckService;
  let known: Set<string>;
  let existing: Set<number>;

  beforeEach(() => {
    serverLanguage = 'es';
    bucket = 'bucket';
    known = new Set(['verdadero']);
    existing = new Set();
    meedan = {
      probe: jest.fn().mockResolvedValue({
        teamName: 'iVerify Honduras',
        itemsInWorkspace: 293,
        matching: 4,
      }),
      page: jest.fn().mockResolvedValue(pageOf([])),
    };
    // The import's own check, made simple: a verdict is found when its name is in `known`
    imports = {
      check: jest.fn(
        async (items: ImportStoryInput[]): Promise<StoryCheckResult[]> =>
          items.map((item) => {
            const bad = item.title.includes('BAD');
            const here = existing.has(item.checkId);
            const verdictUnmatched =
              item.verdict && !known.has(item.verdict.toLowerCase());
            const categoryUnmatched =
              item.category && !known.has(item.category.toLowerCase());
            return {
              checkId: item.checkId,
              outcome: bad
                ? StoryImportOutcome.FAILED
                : here
                  ? StoryImportOutcome.DUPLICATE
                  : StoryImportOutcome.WOULD_CREATE,
              storyId: here ? 'STORY-2025-001' : null,
              message: bad ? 'The title is empty' : null,
              warnings: [],
              unmatchedVerdict: verdictUnmatched ? item.verdict! : null,
              unmatchedCategory: categoryUnmatched ? item.category! : null,
            };
          }),
      ),
    };
    audit = { record: jest.fn().mockResolvedValue(undefined) };
    service = new MigrationCheckService(
      meedan as never,
      imports as never,
      audit as never,
      {
        get: (name: string) =>
          name === 'publishing' ? { language: serverLanguage } : { bucket },
      } as never,
    );
  });

  /** Starts a check and waits until it is over */
  const run = async (
    input: CheckInput = INPUT,
    caller: Caller = by,
  ): Promise<CheckJob> => {
    const job = await service.start(input, caller);
    for (let i = 0; i < 200 && job.status === 'running'; i++) {
      await new Promise((resolve) => setImmediate(resolve));
    }
    return service.get(job.id, caller.user.id);
  };

  describe('the report', () => {
    it('counts what would be added, what is here already and what cannot be imported', async () => {
      existing.add(2);
      meedan.page.mockResolvedValue(
        pageOf([
          node(1),
          node(2),
          node(3, { title: 'BAD' }),
          node(4, { state: null, status: 'Verificación Pendiente' }),
        ]),
      );
      const job = await run();
      expect(job.status).toBe('done');
      expect(job.report).toMatchObject({
        teamName: 'iVerify Honduras',
        itemsInWorkspace: 293,
        matching: 4,
        read: 4,
        wouldCreate: 2,
        alreadyHere: 1,
        cannotImport: 1,
        problems: [{ checkId: 3, message: 'The title is empty' }],
      });
      expect(job.report?.byImportedStatus).toEqual(
        expect.arrayContaining([
          { name: 'published', count: 3 },
          { name: 'pending', count: 1 },
        ]),
      );
    });

    it('reads every page, passing on the cursor', async () => {
      meedan.page
        .mockResolvedValueOnce(pageOf([node(1), node(2)], true, 'c1'))
        .mockResolvedValueOnce(pageOf([node(3)], false, null));
      const job = await run();
      expect(meedan.page.mock.calls.map((call) => call[2])).toEqual([
        null,
        'c1',
      ]);
      expect(job.read).toBe(3);
      expect(job.total).toBe(4);
    });

    it('lists the verdicts Meedan uses, those that are missing first, with how many stories each is for', async () => {
      meedan.page.mockResolvedValue(
        pageOf([
          node(1),
          node(2, { status: 'FALSO' }),
          node(3, { status: 'FALSO' }),
          node(4, { status: 'ENGAÑOSO' }),
        ]),
      );
      const { report } = await run();
      expect(report?.verdicts).toEqual([
        { name: 'FALSO', stories: 2, found: false },
        { name: 'ENGAÑOSO', stories: 1, found: false },
        { name: 'VERDADERO', stories: 1, found: true },
      ]);
    });

    it('lists the categories, matched or not', async () => {
      meedan.page.mockResolvedValue(
        pageOf([
          node(1, { category: 'Política' }),
          node(2, { category: 'Política' }),
          node(3, { category: 'verdadero' }),
        ]),
      );
      const { report } = await run();
      expect(report?.categories).toEqual([
        { name: 'Política', stories: 2, found: false },
        { name: 'verdadero', stories: 1, found: true },
      ]);
    });

    it('counts the fields that are there', async () => {
      meedan.page.mockResolvedValue(
        pageOf([
          node(1, { category: 'x', image: 'https://a.org/i.png' }),
          node(2),
        ]),
      );
      const { report } = await run();
      expect(report).toMatchObject({
        withCategory: 1,
        withPicture: 1,
        withReportHeadline: 2,
      });
    });
  });

  describe('what is missing', () => {
    const codes = (job: CheckJob) =>
      Object.fromEntries(job.report!.findings.map((f) => [f.code, f]));

    it('must be fixed when a verdict that published stories need is not here', async () => {
      meedan.page.mockResolvedValue(
        pageOf([node(1, { status: 'FALSO' }), node(2)]),
      );
      const job = await run();
      expect(codes(job).verdict_missing).toMatchObject({
        severity: 'must',
        count: 1,
      });
      expect(job.report?.ready).toBe(false);
    });

    it('is ready when nothing has to be fixed', async () => {
      meedan.page.mockResolvedValue(pageOf([node(1), node(2)]));
      const job = await run();
      expect(job.report?.ready).toBe(true);
      expect(job.report?.findings.some((f) => f.severity === 'must')).toBe(
        false,
      );
    });

    it('is only worth fixing when some stories cannot be imported, and must be fixed when there is nothing to import', async () => {
      meedan.page.mockResolvedValue(pageOf([node(1, { title: 'BAD' })]));
      const job = await run();
      expect(codes(job).cannot_import).toMatchObject({
        severity: 'should',
        count: 1,
      });
      // They are left out when the person confirms, so they do not stop the import
      expect(job.report?.ready).toBe(true);

      meedan.page.mockResolvedValue(pageOf([]));
      const empty = await run();
      expect(codes(empty).nothing_to_import.severity).toBe('must');
      expect(empty.report?.ready).toBe(false);
    });

    it('is only worth fixing when a category is not here', async () => {
      meedan.page.mockResolvedValue(
        pageOf([node(1, { category: 'Política' })]),
      );
      const job = await run();
      expect(codes(job).category_missing).toMatchObject({
        severity: 'should',
        count: 1,
      });
      expect(job.report?.ready).toBe(true);
    });

    it('is worth fixing when a published story has no verdict at all', async () => {
      meedan.page.mockResolvedValue(pageOf([node(1, { status: '' })]));
      const job = await run();
      expect(codes(job).no_verdict).toMatchObject({
        severity: 'should',
        count: 1,
      });
    });

    it('says when the language of the site is not the language of the names that did not match', async () => {
      serverLanguage = 'en';
      meedan.page.mockResolvedValue(pageOf([node(1, { status: 'FALSO' })]));
      expect(codes(await run()).server_language).toMatchObject({
        severity: 'should',
        detail: 'en|es-hn',
      });

      serverLanguage = 'es';
      expect(codes(await run()).server_language).toBeUndefined();

      // Nothing to say about the language when every name was found
      serverLanguage = 'en';
      meedan.page.mockResolvedValue(pageOf([node(1)]));
      expect(codes(await run()).server_language).toBeUndefined();
    });

    it('says when there are pictures and nowhere to keep them', async () => {
      bucket = undefined;
      meedan.page.mockResolvedValue(
        pageOf([node(1, { image: 'https://a.org/i.png' })]),
      );
      expect(codes(await run()).no_storage).toMatchObject({
        severity: 'should',
        count: 1,
      });
      bucket = 'bucket';
      expect(codes(await run()).no_storage).toBeUndefined();
    });

    it('tells, for information, what is already here, what nobody is assigned to and that pictures were not fetched', async () => {
      existing.add(1);
      meedan.page.mockResolvedValue(
        pageOf([
          node(1),
          node(2, { state: null, status: 'EN PROGRESO' }),
          node(3, { image: 'https://a.org/i.png' }),
        ]),
      );
      const found = codes(await run());
      expect(found.already_here).toMatchObject({ severity: 'info', count: 1 });
      expect(found.not_assigned).toMatchObject({ severity: 'info', count: 1 });
      expect(found.pictures_not_checked).toMatchObject({
        severity: 'info',
        count: 1,
      });
    });
  });

  describe('when Meedan cannot be read', () => {
    it.each(['key', 'workspace', 'unreachable', 'busy'] as const)(
      'ends as failed with the reason %s',
      async (kind) => {
        meedan.probe.mockRejectedValue(new MeedanError(kind, 'No'));
        const job = await run();
        expect(job).toMatchObject({
          status: 'failed',
          failure: kind,
          failureMessage: 'No',
          report: null,
        });
      },
    );

    it('ends as failed when it stops half way', async () => {
      meedan.page
        .mockResolvedValueOnce(pageOf([node(1)], true, 'c1'))
        .mockRejectedValueOnce(new MeedanError('busy', 'Busy'));
      const job = await run();
      expect(job).toMatchObject({ status: 'failed', failure: 'busy', read: 1 });
    });

    it('does not tell what went wrong inside, only that it did', async () => {
      meedan.probe.mockRejectedValue(new Error(`database said ${KEY}`));
      const job = await run();
      expect(job.failure).toBe('unexpected');
      expect(JSON.stringify(job)).not.toContain(KEY);
    });
  });

  describe('running one', () => {
    it('answers at once, and is read by its ID by the person who started it only', async () => {
      let release: (page: MeedanPage) => void = () => undefined;
      meedan.page.mockReturnValue(
        new Promise((resolve) => (release = resolve)),
      );
      const job = await service.start(INPUT, by);
      expect(job.status).toBe('running');
      expect(() => service.get(job.id, 'u2')).toThrow(NotFoundException);
      expect(service.get(job.id, 'u1')).toBe(job);
      release(pageOf([node(1)]));
    });

    it('lets one check of a person run at a time, and others run beside it', async () => {
      meedan.page.mockReturnValue(new Promise(() => undefined));
      await service.start(INPUT, by);
      await expect(service.start(INPUT, by)).rejects.toThrow(ConflictException);
      await expect(service.start(INPUT, other)).resolves.toBeDefined();
    });

    it('can be cancelled by the person who started it', async () => {
      meedan.page.mockImplementation(
        (_c: unknown, _r: unknown, _cursor: unknown, signal: AbortSignal) =>
          new Promise((_resolve, reject) =>
            signal.addEventListener('abort', () =>
              reject(new Error('aborted')),
            ),
          ),
      );
      const job = await service.start(INPUT, by);
      expect(() => service.cancel(job.id, 'u2')).toThrow(NotFoundException);
      service.cancel(job.id, 'u1');
      for (let i = 0; i < 50 && job.status === 'running'; i++) {
        await new Promise((resolve) => setImmediate(resolve));
      }
      expect(job.status).toBe('cancelled');
      expect(job.failure).toBeNull();
    });

    it('forgets a check some hours after it is over', async () => {
      meedan.page.mockResolvedValue(pageOf([node(1)]));
      const job = await run();
      job.finishedAt = new Date(Date.now() - 4 * 60 * 60 * 1000);
      expect(() => service.get(job.id, 'u1')).toThrow(NotFoundException);
    });

    it('can be started again once the one before is over', async () => {
      meedan.page.mockResolvedValue(pageOf([node(1)]));
      await run();
      await expect(run()).resolves.toMatchObject({ status: 'done' });
    });
  });

  describe('the key', () => {
    it('is not in the check that is kept and returned, nor in the audit log, nor in the report', async () => {
      meedan.page.mockResolvedValue(pageOf([node(1, { status: 'FALSO' })]));
      const job = await run();
      expect(JSON.stringify(job)).not.toContain(KEY);
      expect(JSON.stringify(audit.record.mock.calls)).not.toContain(KEY);
    });

    it('is used for Meedan, for this check only', async () => {
      meedan.page.mockResolvedValue(pageOf([node(1)]));
      await run();
      expect(meedan.probe.mock.calls[0][0]).toMatchObject({
        apiKey: KEY,
        workspace: INPUT.workspace,
      });
      expect(meedan.page.mock.calls[0][0]).toMatchObject({ apiKey: KEY });
    });
  });

  describe('the audit log', () => {
    it('records who checked which workspace, with the counts', async () => {
      meedan.page.mockResolvedValue(
        pageOf([node(1), node(2, { status: 'FALSO' })]),
      );
      await run();
      expect(audit.record).toHaveBeenCalledTimes(1);
      const entry = audit.record.mock.calls[0][0];
      expect(entry).toMatchObject({
        by,
        action: 'migration.checked',
        entityType: 'migration',
        changes: {
          workspace: 'iverify-honduras-cheki',
          result: 'done',
          read: 2,
          wouldCreate: 2,
          ready: false,
        },
      });
    });

    it('records a check that failed, and does not fail when it cannot write the record', async () => {
      meedan.probe.mockRejectedValue(new MeedanError('key', 'No'));
      audit.record.mockRejectedValue(new Error('database down'));
      const job = await run();
      expect(job.status).toBe('failed');
      expect(audit.record).toHaveBeenCalled();
    });
  });

  describe('a check that does not end', () => {
    it('stops when Meedan sends the same cursor again', async () => {
      meedan.page.mockResolvedValue(pageOf([node(1)], true, 'same'));
      const job = await run();
      // First page ends at 'same'; the second returns 'same' again, so there is no third
      expect(meedan.page).toHaveBeenCalledTimes(2);
      expect(job.status).toBe('done');
    });

    it('stops when Meedan says there is more but sends no items or no cursor', async () => {
      meedan.page.mockResolvedValue(pageOf([], true, 'c1'));
      expect((await run()).status).toBe('done');
      expect(meedan.page).toHaveBeenCalledTimes(1);
      meedan.page.mockClear();
      meedan.page.mockResolvedValue(pageOf([node(1)], true, null));
      expect((await run()).status).toBe('done');
      expect(meedan.page).toHaveBeenCalledTimes(1);
    });

    it('fails when it needs far more pages than the count of items says', async () => {
      let n = 0;
      meedan.page.mockImplementation(async () =>
        pageOf([node(++n)], true, `c${n}`),
      );
      const job = await run();
      expect(job).toMatchObject({ status: 'failed', failure: 'stuck' });
      // 4 items matched: one page, and five more are allowed
      expect(meedan.page.mock.calls.length).toBeLessThanOrEqual(6);
    });

    it('fails when it runs for too long', async () => {
      const real = Date.now;
      let now = real();
      jest.spyOn(Date, 'now').mockImplementation(() => now);
      meedan.page.mockImplementation(async () => {
        now += 20 * 60 * 1000;
        return pageOf([node(1)], true, `c${now}`);
      });
      const job = await run();
      jest.restoreAllMocks();
      expect(job).toMatchObject({ status: 'failed', failure: 'timeout' });
    });
  });

  describe('the checks that are kept', () => {
    it('keeps only the newest check of a person', async () => {
      meedan.page.mockResolvedValue(pageOf([node(1)]));
      const first = await run();
      const second = await run();
      expect(() => service.get(first.id, 'u1')).toThrow(NotFoundException);
      expect(service.get(second.id, 'u1')).toBe(second);
    });

    it('makes room for a new check by dropping the oldest finished one, however many were tried', async () => {
      meedan.probe.mockRejectedValue(new MeedanError('key', 'No'));
      const ids: string[] = [];
      for (let i = 0; i < 30; i++) {
        const caller = {
          user: { id: `user-${i}`, name: 'n', email: 'e@x.org' },
          ip: '1.1.1.1',
        } as Caller;
        ids.push((await run(INPUT, caller)).id);
      }
      // Every start worked, and the newest are the ones kept
      expect(() => service.get(ids[29], 'user-29')).not.toThrow();
      expect(() => service.get(ids[0], 'user-0')).toThrow(NotFoundException);
    });

    it('refuses a start only when all the places are taken by running checks', async () => {
      meedan.probe.mockReturnValue(new Promise(() => undefined));
      for (let i = 0; i < 20; i++) {
        await service.start(INPUT, {
          user: { id: `user-${i}`, name: 'n', email: 'e@x.org' },
          ip: '1.1.1.1',
        } as Caller);
      }
      await expect(
        service.start(INPUT, {
          user: { id: 'user-x', name: 'n', email: 'e@x.org' },
          ip: '1.1.1.1',
        } as Caller),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('the language of the names', () => {
    it('is refused when there are no names for it', async () => {
      await expect(
        service.start({ ...INPUT, language: 'xx' }, by),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.probe({ ...INPUT, language: 'constructor' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('is accepted with a country the names are not kept for, by its language', async () => {
      meedan.page.mockResolvedValue(pageOf([node(1)]));
      const job = await run({ ...INPUT, language: 'es-co' });
      expect(job.status).toBe('done');
    });
  });

  describe('what is offered', () => {
    it('gives the languages of the labels and the settings of the site', () => {
      expect(service.setup()).toMatchObject({
        serverLanguage: 'es',
        storageConfigured: true,
        labelLanguages: expect.arrayContaining(['es-hn', 'en', 'fr']),
      });
    });

    it('checks the connection without keeping anything', async () => {
      await service.probe(INPUT);
      expect(meedan.probe).toHaveBeenCalledWith(INPUT, INPUT);
      expect(audit.record).not.toHaveBeenCalled();
    });
  });
});
