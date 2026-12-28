import { ConfigService } from '@nestjs/config';
import { SecurityLogService } from './security-log.service';

const fakeQuery = (result: [unknown[], number] = [[], 0]) => {
  const query = {
    conditions: [] as [string, object][],
    taken: undefined as number | undefined,
    skipped: undefined as number | undefined,
    andWhere: jest.fn((sql: string, params: object) => {
      query.conditions.push([sql, params]);
      return query;
    }),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    take: jest.fn((n: number) => {
      query.taken = n;
      return query;
    }),
    skip: jest.fn((n: number) => {
      query.skipped = n;
      return query;
    }),
    getManyAndCount: jest.fn().mockResolvedValue(result),
  };
  return query;
};

const buildService = (
  repository: object,
  securityLogRetentionDays = 180,
): SecurityLogService =>
  new SecurityLogService(
    repository as never,
    new ConfigService({ securityLogRetentionDays }) as never,
  );

describe('SecurityLogService', () => {
  describe('record', () => {
    it('writes the event', async () => {
      const insert = jest.fn();

      await buildService({ insert }).record({
        type: 'login.failed',
        userId: 'user-1',
        ip: '203.0.113.7',
        details: { accountKnown: true },
      });

      expect(insert).toHaveBeenCalledWith({
        type: 'login.failed',
        userId: 'user-1',
        ip: '203.0.113.7',
        details: { accountKnown: true },
      });
    });

    it('leaves out what is not known', async () => {
      const insert = jest.fn();

      await buildService({ insert }).record({ type: 'login.blocked' });

      expect(insert).toHaveBeenCalledWith({
        type: 'login.blocked',
        userId: null,
        ip: null,
        details: null,
      });
    });

    it('never fails the request when the log cannot be written', async () => {
      const insert = jest.fn().mockRejectedValue(new Error('disk full'));

      await expect(
        buildService({ insert }).record({ type: 'login.succeeded' }),
      ).resolves.toBeUndefined();
    });
  });

  describe('list', () => {
    it('returns the newest events first, with the total', async () => {
      const query = fakeQuery([[{ id: 'a' }], 1]);
      const service = buildService({ createQueryBuilder: () => query });

      expect(await service.list()).toEqual({ items: [{ id: 'a' }], total: 1 });
      expect(query.orderBy).toHaveBeenCalledWith('event.occurredAt', 'DESC');
      expect(query.taken).toBe(50);
      expect(query.skipped).toBe(0);
    });

    it('filters by type, user, address and time, and pages', async () => {
      const query = fakeQuery();
      const service = buildService({ createQueryBuilder: () => query });
      const from = new Date('2026-10-01T00:00:00Z');
      const to = new Date('2026-10-31T00:00:00Z');

      await service.list(
        {
          type: 'login.failed',
          userId: 'user-1',
          ip: '203.0.113.7',
          from,
          to,
        },
        { limit: 10, offset: 30 },
      );

      expect(query.conditions).toEqual([
        ['event.type = :type', { type: 'login.failed' }],
        ['event.userId = :userId', { userId: 'user-1' }],
        ['event.ip = :ip', { ip: '203.0.113.7' }],
        ['event.occurredAt >= :from', { from }],
        ['event.occurredAt <= :to', { to }],
      ]);
      expect(query.taken).toBe(10);
      expect(query.skipped).toBe(30);
    });
  });

  describe('purgeExpired', () => {
    const buildDelete = (execute: jest.Mock) => {
      const builder = {
        delete: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        execute,
      };
      return { builder, repository: { createQueryBuilder: () => builder } };
    };

    it('deletes what is older than the retention period and says how many', async () => {
      const { builder, repository } = buildDelete(
        jest.fn().mockResolvedValue({ affected: 12 }),
      );

      expect(await buildService(repository, 90).purgeExpired()).toBe(12);
      expect(builder.where).toHaveBeenCalledWith(
        expect.stringContaining('make_interval(days => :days)'),
        { days: 90 },
      );
    });

    it('uses the default of 180 days from the settings', async () => {
      const { builder, repository } = buildDelete(
        jest.fn().mockResolvedValue({ affected: 0 }),
      );

      await buildService(repository).purgeExpired();

      expect(builder.where.mock.calls[0][1]).toEqual({ days: 180 });
    });

    it('survives a failure and reports nothing deleted', async () => {
      const { repository } = buildDelete(
        jest.fn().mockRejectedValue(new Error('connection lost')),
      );

      expect(await buildService(repository).purgeExpired()).toBe(0);
    });
  });

  describe('clean-up schedule', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('cleans up at start-up and then every hour, until the app stops', () => {
      const execute = jest.fn().mockResolvedValue({ affected: 0 });
      const builder = {
        delete: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        execute,
      };
      const service = buildService({ createQueryBuilder: () => builder });

      service.onApplicationBootstrap();
      expect(execute).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(60 * 60 * 1000);
      expect(execute).toHaveBeenCalledTimes(2);
      jest.advanceTimersByTime(60 * 60 * 1000);
      expect(execute).toHaveBeenCalledTimes(3);

      service.onModuleDestroy();
      jest.advanceTimersByTime(5 * 60 * 60 * 1000);
      expect(execute).toHaveBeenCalledTimes(3);
    });
  });
});
