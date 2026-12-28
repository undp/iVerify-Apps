import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { Caller } from '../common/caller';
import {
  StoryImportOutcome,
  type StoryImportResult,
} from '../story-import/story-import.service';
import type { ImportStoryInput } from '../story-import/story-import.types';
import { MeedanError } from './meedan.client';
import type { MeedanNode, MeedanPage } from './meedan.types';
import {
  fingerprintOf,
  type CheckInput,
  type CheckJob,
} from './migration-check.service';
import {
  MigrationImportService,
  type ImportJob,
} from './migration-import.service';

const KEY = 'secret-key-123';
const by = {
  user: { id: 'u1', name: 'Ana', email: 'a@x.org' },
  ip: '1.1.1.1',
} as Caller;

const INPUT: CheckInput = {
  workspace: 'iverify-honduras-cheki',
  apiKey: KEY,
  startDate: '2025-01-01T00:00:00.000Z',
  endDate: null,
  language: 'es-hn',
  resolvedStatus: 'final_approval',
};

const node = (dbid: number, status = 'VERDADERO'): MeedanNode =>
  ({
    dbid,
    title: `Afirmación ${dbid}`,
    created_at: String(1749081600 + dbid),
    tasks: { edges: [] },
    verification: {
      data: {
        fields: [
          { field_name: 'verification_status_status', formatted_value: status },
        ],
      },
    },
    report: { data: { state: 'published', options: { headline: `T${dbid}` } } },
  }) as MeedanNode;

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

const result = (
  item: ImportStoryInput,
  outcome: StoryImportOutcome,
  extra: Partial<StoryImportResult> = {},
): StoryImportResult => ({
  checkId: item.checkId,
  outcome,
  storyId: null,
  message: null,
  warnings: [],
  ...extra,
});

describe('MigrationImportService', () => {
  let meedan: { probe: jest.Mock; page: jest.Mock };
  let imports: { import: jest.Mock; check: jest.Mock };
  let checks: { get: jest.Mock };
  let audit: { record: jest.Mock };
  let check: CheckJob;
  let service: MigrationImportService;

  beforeEach(() => {
    meedan = {
      probe: jest.fn().mockResolvedValue({
        teamName: 'Honduras',
        itemsInWorkspace: 10,
        matching: 4,
      }),
      page: jest.fn().mockResolvedValue(pageOf([])),
    };
    imports = {
      import: jest.fn(async (items: ImportStoryInput[]) =>
        items.map((item) => result(item, StoryImportOutcome.CREATED)),
      ),
      // What the story import says just before importing: everything would be added, with every verdict found
      check: jest.fn(async (items: ImportStoryInput[]) =>
        items.map((item) => ({
          ...result(item, StoryImportOutcome.WOULD_CREATE),
          unmatchedVerdict: null,
          unmatchedCategory: null,
        })),
      ),
    };
    check = {
      id: 'check-1',
      ownerId: 'u1',
      status: 'done',
      fingerprint: fingerprintOf(INPUT),
      report: { cannotImport: 0, matching: 4, findings: [] },
    } as unknown as CheckJob;
    checks = { get: jest.fn(() => check) };
    audit = { record: jest.fn().mockResolvedValue(undefined) };
    service = new MigrationImportService(
      meedan as never,
      imports as never,
      checks as never,
      audit as never,
    );
  });

  const start = (
    input: CheckInput = INPUT,
    acknowledged = false,
    images = false,
    caller: Caller = by,
  ) => service.start(input, 'check-1', acknowledged, images, caller);

  const run = async (...args: Parameters<typeof start>): Promise<ImportJob> => {
    const job = await start(...args);
    for (let i = 0; i < 200 && job.status === 'running'; i++) {
      await new Promise((resolve) => setImmediate(resolve));
    }
    return service.get(job.id, by.user.id);
  };

  describe('when it may start', () => {
    it('needs a check that has finished', async () => {
      check.status = 'running';
      await expect(start()).rejects.toThrow(BadRequestException);
      check.status = 'failed';
      await expect(start()).rejects.toThrow(BadRequestException);
    });

    it('needs the settings the check was made with, aliases included', async () => {
      await expect(
        start({ ...INPUT, startDate: '2024-01-01T00:00:00.000Z' }),
      ).rejects.toThrow(/not the ones the check was made with/);
      await expect(
        start({ ...INPUT, verdictAliases: { FALSO: 'False' } }),
      ).rejects.toThrow(BadRequestException);
      expect(meedan.probe).not.toHaveBeenCalled();
    });

    it('does not mind the key, the case of the names or the order of the aliases', async () => {
      check.fingerprint = fingerprintOf({
        ...INPUT,
        verdictAliases: { FALSO: 'False', engañoso: 'Misleading' },
      });
      await expect(
        start({
          ...INPUT,
          workspace: 'IVERIFY-honduras-cheki',
          apiKey: 'another-key',
          verdictAliases: { ENGAÑOSO: 'misleading', falso: 'FALSE' },
        }),
      ).resolves.toBeDefined();
    });

    it.each(['nothing_to_import', 'verdict_missing'])(
      'is refused while the check has %s in it',
      async (code) => {
        check.report!.findings = [
          { code, severity: 'must', count: 1, detail: null },
        ] as never;
        await expect(start()).rejects.toThrow(/has to be fixed first/);
      },
    );

    it('is allowed with findings that only advise, or that are about stories left out', async () => {
      check.report!.findings = [
        {
          code: 'category_missing',
          severity: 'should',
          count: 2,
          detail: null,
        },
        { code: 'cannot_import', severity: 'must', count: 1, detail: null },
      ] as never;
      check.report!.cannotImport = 0;
      await expect(start()).resolves.toBeDefined();
    });

    it('needs the person to confirm that stories which cannot be imported are left out', async () => {
      check.report!.cannotImport = 3;
      await expect(start()).rejects.toThrow(/confirm that they are left out/);
      await expect(start(INPUT, true)).resolves.toBeDefined();
    });

    it("only follows the person's own check", async () => {
      checks.get.mockImplementation(() => {
        throw new NotFoundException('There is no such check');
      });
      await expect(start()).rejects.toThrow(NotFoundException);
    });

    it('lets one import run at a time', async () => {
      meedan.probe.mockReturnValue(new Promise(() => undefined));
      await start();
      await expect(start()).rejects.toThrow(ConflictException);
    });

    it('keeps only the newest import of a person', async () => {
      meedan.page.mockResolvedValue(pageOf([node(1)]));
      const first = await run();
      const second = await run();
      expect(() => service.get(first.id, 'u1')).toThrow(NotFoundException);
      expect(service.get(second.id, 'u1')).toBe(second);
    });

    it('can start again once the one before is over', async () => {
      meedan.page.mockResolvedValue(pageOf([node(1)]));
      await run();
      await expect(run()).resolves.toMatchObject({ status: 'done' });
    });
  });

  describe('importing', () => {
    it('gives every page to the story import, for real, in the order Meedan sent them', async () => {
      meedan.page
        .mockResolvedValueOnce(pageOf([node(1), node(2)], true, 'c1'))
        .mockResolvedValueOnce(pageOf([node(3)], false, null));
      const job = await run();
      expect(job).toMatchObject({
        status: 'done',
        read: 3,
        total: 4,
        created: 3,
        alreadyHere: 0,
        failed: 0,
      });
      const pages = imports.import.mock.calls.map((call) =>
        call[0].map((item: ImportStoryInput) => item.checkId),
      );
      expect(pages).toEqual([[1, 2], [3]]);
      expect(imports.import.mock.calls[0][1]).toBe(false); // not a dry run
      expect(imports.import.mock.calls[0][2]).toBe(by);
    });

    it('counts what was added, what was already here and what failed, with the reason', async () => {
      meedan.page.mockResolvedValue(pageOf([node(1), node(2), node(3)]));
      imports.import.mockImplementation(async (items: ImportStoryInput[]) => [
        result(items[0], StoryImportOutcome.CREATED),
        result(items[1], StoryImportOutcome.DUPLICATE),
        result(items[2], StoryImportOutcome.FAILED, { message: 'Too long' }),
      ]);
      const job = await run();
      expect(job).toMatchObject({ created: 1, alreadyHere: 1, failed: 1 });
      expect(job.failures).toEqual([{ checkId: 3, message: 'Too long' }]);
    });

    it('counts the warnings by kind, most often first', async () => {
      meedan.page.mockResolvedValue(pageOf([node(1), node(2), node(3)]));
      imports.import.mockImplementation(async (items: ImportStoryInput[]) =>
        items.map((item, index) =>
          result(item, StoryImportOutcome.CREATED, {
            warnings:
              index === 0
                ? ['No category called "A"']
                : ['The story is not assigned to anyone'],
          }),
        ),
      );
      const job = await run();
      expect(job.warnings).toEqual([
        { name: 'The story is not assigned to anyone', count: 2 },
        { name: 'No category called "A"', count: 1 },
      ]);
    });

    it('asks for the pictures only when told to', async () => {
      meedan.page.mockResolvedValue(pageOf([node(1)]));
      await run(INPUT, false, false);
      expect(imports.import.mock.calls[0][3]).toBe(false);
      imports.import.mockClear();
      await run(INPUT, false, true);
      expect(imports.import.mock.calls[0][3]).toBe(true);
    });

    it('uses the aliases the person chose', async () => {
      const aliased: CheckInput = {
        ...INPUT,
        verdictAliases: { FALSO: 'False' },
      };
      check.fingerprint = fingerprintOf(aliased);
      meedan.page.mockResolvedValue(pageOf([node(1, 'FALSO')]));
      await run(aliased);
      expect(imports.import.mock.calls[0][0][0].verdict).toBe('False');
    });
  });

  describe('when things changed after the check', () => {
    const lookup = (missing: Record<number, string>) =>
      imports.check.mockImplementation(async (items: ImportStoryInput[]) =>
        items.map((item) => ({
          ...result(item, StoryImportOutcome.WOULD_CREATE),
          unmatchedVerdict: missing[item.checkId] ?? null,
          unmatchedCategory: null,
        })),
      );

    it('does not import a story that needs a verdict that is not here now, and lists it', async () => {
      lookup({ 2: 'ENGAÑOSO' });
      meedan.page.mockResolvedValue(pageOf([node(1), node(2), node(3)]));
      const job = await run();
      expect(job).toMatchObject({ status: 'done', created: 2, failed: 1 });
      expect(
        imports.import.mock.calls[0][0].map(
          (item: ImportStoryInput) => item.checkId,
        ),
      ).toEqual([1, 3]);
      expect(job.failures).toEqual([
        {
          checkId: 2,
          message: expect.stringContaining(
            'The verdict "ENGAÑOSO" is not here',
          ),
        },
      ]);
    });

    it('imports a story whose verdict is missing when it does not need one', async () => {
      lookup({ 2: 'ENGAÑOSO' });
      const pending = node(2, 'VERIFICACIÓN PENDIENTE');
      pending.report = null;
      meedan.page.mockResolvedValue(pageOf([node(1), pending]));
      const job = await run();
      expect(job).toMatchObject({ created: 2, failed: 0 });
    });

    it('does not call the import at all for a page where every story is held back', async () => {
      lookup({ 1: 'FALSO' });
      meedan.page.mockResolvedValue(pageOf([node(1)]));
      const job = await run();
      expect(imports.import).not.toHaveBeenCalled();
      expect(job).toMatchObject({ status: 'done', created: 0, failed: 1 });
    });
  });

  describe('when it does not go well', () => {
    it.each(['key', 'workspace', 'unreachable', 'busy'] as const)(
      'ends as failed with the reason %s, keeping what was added',
      async (kind) => {
        meedan.page
          .mockResolvedValueOnce(pageOf([node(1)], true, 'c1'))
          .mockRejectedValueOnce(new MeedanError(kind, 'No'));
        const job = await run();
        expect(job).toMatchObject({
          status: 'failed',
          failure: kind,
          created: 1,
        });
      },
    );

    it('does not say what went wrong inside', async () => {
      imports.import.mockRejectedValue(new Error(`database said ${KEY}`));
      meedan.page.mockResolvedValue(pageOf([node(1)]));
      const job = await run();
      expect(job.failure).toBe('unexpected');
      expect(JSON.stringify(job)).not.toContain(KEY);
    });

    it('fails as too long, not as Meedan being busy, when it goes on for hours', async () => {
      const real = Date.now;
      let now = real();
      jest.spyOn(Date, 'now').mockImplementation(() => now);
      meedan.page.mockImplementation(async () => {
        now += 2 * 60 * 60 * 1000;
        return pageOf([node(1)], true, `c${now}`);
      });
      let job: ImportJob;
      try {
        job = await start();
        for (let i = 0; i < 200 && job.status === 'running'; i++) {
          await new Promise((resolve) => setImmediate(resolve));
        }
      } finally {
        jest.restoreAllMocks();
      }
      expect(job).toMatchObject({ status: 'failed', failure: 'timeout' });
    });

    it('stops when Meedan sends the same cursor again', async () => {
      meedan.page.mockResolvedValue(pageOf([node(1)], true, 'same'));
      const job = await run();
      expect(job.status).toBe('done');
      expect(meedan.page).toHaveBeenCalledTimes(2);
    });
  });

  describe('stopping', () => {
    it('is possible after the page it is on, and what was added stays', async () => {
      let release: () => void = () => undefined;
      meedan.page.mockResolvedValue(pageOf([node(1)], true, 'c1'));
      imports.import.mockImplementation(
        (items: ImportStoryInput[]) =>
          new Promise((resolve) => {
            release = () =>
              resolve(
                items.map((item) => result(item, StoryImportOutcome.CREATED)),
              );
          }),
      );
      const job = await start();
      await new Promise((resolve) => setImmediate(resolve));
      await new Promise((resolve) => setImmediate(resolve));
      expect(() => service.cancel(job.id, 'u2')).toThrow(NotFoundException);
      service.cancel(job.id, 'u1');
      release();
      for (let i = 0; i < 50 && job.status === 'running'; i++) {
        await new Promise((resolve) => setImmediate(resolve));
      }
      expect(job.status).toBe('cancelled');
      expect(job.created).toBe(1);
      expect(meedan.page).toHaveBeenCalledTimes(1);
    });
  });

  describe('who can read it', () => {
    it('is read by the person who started it only', async () => {
      meedan.page.mockResolvedValue(pageOf([node(1)]));
      const job = await run();
      expect(() => service.get(job.id, 'u2')).toThrow(NotFoundException);
      expect(() => service.get('nope', 'u1')).toThrow(NotFoundException);
    });

    it('is forgotten some hours after it is over', async () => {
      meedan.page.mockResolvedValue(pageOf([node(1)]));
      const job = await run();
      job.finishedAt = new Date(Date.now() - 4 * 60 * 60 * 1000);
      expect(() => service.get(job.id, 'u1')).toThrow(NotFoundException);
    });
  });

  describe('the key and the audit log', () => {
    it('is used for Meedan and is nowhere in the job or the audit log', async () => {
      meedan.page.mockResolvedValue(pageOf([node(1)]));
      const job = await run();
      expect(meedan.probe.mock.calls[0][0]).toMatchObject({ apiKey: KEY });
      expect(meedan.page.mock.calls[0][0]).toMatchObject({ apiKey: KEY });
      expect(JSON.stringify(job)).not.toContain(KEY);
      expect(JSON.stringify(audit.record.mock.calls)).not.toContain(KEY);
    });

    it('records who imported from which workspace, with the counts', async () => {
      meedan.page.mockResolvedValue(pageOf([node(1), node(2)]));
      await run(INPUT, false, true);
      expect(audit.record).toHaveBeenCalledTimes(1);
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        by,
        action: 'migration.imported',
        entityType: 'migration',
        changes: {
          workspace: 'iverify-honduras-cheki',
          result: 'done',
          read: 2,
          created: 2,
          alreadyHere: 0,
          failed: 0,
          images: true,
          startDate: INPUT.startDate,
          endDate: null,
          language: 'es-hn',
          checkId: 'check-1',
        },
      });
    });

    it('does not fail when the record cannot be written', async () => {
      audit.record.mockRejectedValue(new Error('database down'));
      meedan.page.mockResolvedValue(pageOf([node(1)]));
      await expect(run()).resolves.toMatchObject({ status: 'done' });
    });
  });
});
