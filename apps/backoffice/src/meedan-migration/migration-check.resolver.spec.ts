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
  let resolver: MigrationCheckResolver;

  beforeEach(() => {
    checks = {
      setup: jest.fn(),
      probe: jest.fn(),
      start: jest.fn(),
      get: jest.fn(),
      cancel: jest.fn(),
    };
    resolver = new MigrationCheckResolver(checks as never);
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
});
