import { GraphQLError } from 'graphql';
import type { Caller } from '../common/caller';
import { MeedanError } from './meedan.client';
import { MigrationCheckResolver } from './migration-check.resolver';
import type { CheckJob } from './migration-check.service';

const by = { user: { id: 'u1' }, ip: '1.1.1.1' } as Caller;
const input = {
  workspace: 'team',
  apiKey: 'secret-key-123',
  startDate: '2025-01-01',
  language: 'es-hn',
} as never;

describe('MigrationCheckResolver', () => {
  let checks: Record<'setup' | 'probe' | 'start' | 'get' | 'cancel', jest.Mock>;
  let imports: Record<'start' | 'get' | 'cancel', jest.Mock>;
  let resolver: MigrationCheckResolver;

  beforeEach(() => {
    checks = {
      setup: jest.fn(),
      probe: jest.fn(),
      start: jest.fn(),
      get: jest.fn(),
      cancel: jest.fn(),
    };
    imports = { start: jest.fn(), get: jest.fn(), cancel: jest.fn() };
    resolver = new MigrationCheckResolver(checks as never, imports as never);
  });

  it.each(['key', 'workspace', 'unreachable', 'busy', 'invalid'] as const)(
    'gives a Meedan problem (%s) a code the screen can translate, and no key',
    async (kind) => {
      checks.probe.mockRejectedValue(new MeedanError(kind, 'Said no'));
      const error = await resolver.probeMeedan(input).catch((e) => e);
      expect(error).toBeInstanceOf(GraphQLError);
      expect(error.extensions.code).toBe(`MEEDAN_${kind.toUpperCase()}`);
      expect(error.message).toBe('Said no');
    },
  );

  it('lets any other error through as it is', async () => {
    const fault = new Error('database down');
    checks.probe.mockRejectedValue(fault);
    await expect(resolver.probeMeedan(input)).rejects.toBe(fault);
  });

  it('starts a check for the caller, with an end date turned into nothing when it is empty', async () => {
    checks.start.mockResolvedValue({ id: 'job-1' } as CheckJob);
    await resolver.startMigrationCheck(input, by);
    expect(checks.start).toHaveBeenCalledWith(
      expect.objectContaining({
        workspace: 'team',
        endDate: null,
        resolvedStatus: 'final_approval',
      }),
      by,
    );
  });

  it('reads and cancels a check as the caller only', () => {
    checks.get.mockReturnValue({ id: 'job-1' });
    checks.cancel.mockReturnValue({ id: 'job-1' });
    resolver.migrationCheck('job-1', by);
    resolver.cancelMigrationCheck('job-1', by);
    expect(checks.get).toHaveBeenCalledWith('job-1', 'u1');
    expect(checks.cancel).toHaveBeenCalledWith('job-1', 'u1');
  });

  it('starts an import for the caller with the check it follows and what was confirmed', async () => {
    imports.start.mockResolvedValue({ id: 'import-1' });
    await resolver.startMigrationImport(
      { ...(input as object), importImages: true } as never,
      'check-1',
      true,
      by,
    );
    expect(imports.start).toHaveBeenCalledWith(
      expect.objectContaining({ workspace: 'team' }),
      'check-1',
      true,
      true,
      by,
    );
  });

  it('reads and cancels an import as the caller only', () => {
    imports.get.mockReturnValue({ id: 'import-1' });
    imports.cancel.mockReturnValue({ id: 'import-1' });
    resolver.migrationImport('import-1', by);
    resolver.cancelMigrationImport('import-1', by);
    expect(imports.get).toHaveBeenCalledWith('import-1', 'u1');
    expect(imports.cancel).toHaveBeenCalledWith('import-1', 'u1');
  });
});
