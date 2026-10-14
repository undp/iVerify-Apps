import { Caller } from '../common/caller';
import { AuditEvent } from '../database/entities/audit-event.entity';
import { AuditService } from './audit.service';

const by: Caller = {
  user: {
    id: 'admin-1',
    email: 'admin@example.org',
    name: 'Admin',
    roleId: 'admin-role',
    roleName: 'Admin',
    permissions: ['user.manage'],
    mustChangePassword: false,
  },
  ip: '203.0.113.7',
};

/** A query builder that remembers the conditions it was given */
const fakeQuery = (result: [unknown[], number] = [[], 0]) => {
  const query = {
    conditions: [] as [string, object][],
    order: [] as string[],
    taken: undefined as number | undefined,
    skipped: undefined as number | undefined,
    andWhere: jest.fn((sql: string, params: object) => {
      query.conditions.push([sql, params]);
      return query;
    }),
    orderBy: jest.fn((column: string) => {
      query.order.push(column);
      return query;
    }),
    addOrderBy: jest.fn((column: string) => {
      query.order.push(column);
      return query;
    }),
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

describe('AuditService', () => {
  describe('record', () => {
    const insert = jest.fn();
    const service = new AuditService({ insert } as never);

    beforeEach(() => insert.mockReset());

    it('writes who did what to which record, with the actor as they were at the time', async () => {
      await service.record({
        by,
        action: 'user.created',
        entityType: 'user',
        entityId: 'user-1',
        changes: { name: 'New' },
      });

      expect(insert).toHaveBeenCalledWith({
        actorId: 'admin-1',
        actorName: 'Admin',
        actorEmail: 'admin@example.org',
        action: 'user.created',
        entityType: 'user',
        entityId: 'user-1',
        reason: null,
        changes: { name: 'New' },
        ip: '203.0.113.7',
      });
    });

    it('writes the reason when there is one', async () => {
      await service.record({
        by,
        action: 'story.unpublished',
        entityType: 'story',
        entityId: 'story-9',
        reason: 'Published by mistake',
      });

      expect(insert.mock.calls[0][0].reason).toBe('Published by mistake');
    });

    it('leaves the actor empty when the system made the change', async () => {
      await service.record({
        by: null,
        action: 'user.created',
        entityType: 'user',
        entityId: 'user-1',
      });

      expect(insert.mock.calls[0][0]).toMatchObject({
        actorId: null,
        actorName: null,
        actorEmail: null,
        ip: null,
        changes: null,
      });
    });

    it('writes through the transaction when given its manager, and not through the plain repository', async () => {
      const transactionInsert = jest.fn();
      const manager = {
        getRepository: jest.fn().mockReturnValue({ insert: transactionInsert }),
      };

      await service.record(
        { by, action: 'role.created', entityType: 'role', entityId: 'role-1' },
        manager as never,
      );

      expect(manager.getRepository).toHaveBeenCalledWith(AuditEvent);
      expect(transactionInsert).toHaveBeenCalledTimes(1);
      expect(insert).not.toHaveBeenCalled();
    });

    it('lets a failure reach the caller, so the change it belongs to is rolled back', async () => {
      insert.mockRejectedValue(new Error('disk full'));

      await expect(
        service.record({
          by,
          action: 'user.created',
          entityType: 'user',
          entityId: 'user-1',
        }),
      ).rejects.toThrow('disk full');
    });
  });

  describe('forEntity', () => {
    it('returns every event of one record, oldest first, without paging', async () => {
      const events = [{ id: '1' }, { id: '2' }] as AuditEvent[];
      const find = jest.fn().mockResolvedValue(events);
      const service = new AuditService({ find } as never);

      await expect(service.forEntity('story', 'story-1')).resolves.toBe(events);
      expect(find).toHaveBeenCalledWith({
        where: { entityType: 'story', entityId: 'story-1' },
        order: { occurredAt: 'ASC', id: 'ASC' },
      });
    });
  });

  describe('list', () => {
    const build = (result?: [unknown[], number]) => {
      const query = fakeQuery(result);
      const service = new AuditService({
        createQueryBuilder: () => query,
      } as never);
      return { query, service };
    };

    it('returns the newest events first, with the total', async () => {
      const { query, service } = build([[{ id: 'a' }, { id: 'b' }], 7]);

      const page = await service.list();

      expect(page).toEqual({ items: [{ id: 'a' }, { id: 'b' }], total: 7 });
      expect(query.order[0]).toBe('event.occurredAt');
      expect(query.orderBy).toHaveBeenCalledWith('event.occurredAt', 'DESC');
    });

    it('returns 50 events from the start by default', async () => {
      const { query, service } = build();

      await service.list();

      expect(query.taken).toBe(50);
      expect(query.skipped).toBe(0);
    });

    it('applies the page that was asked for', async () => {
      const { query, service } = build();

      await service.list({}, { limit: 20, offset: 40 });

      expect(query.taken).toBe(20);
      expect(query.skipped).toBe(40);
    });

    it('adds no condition when there is no filter', async () => {
      const { query, service } = build();

      await service.list({});

      expect(query.conditions).toEqual([]);
    });

    it('filters by record, actor and time', async () => {
      const { query, service } = build();
      const from = new Date('2026-10-01T00:00:00Z');
      const to = new Date('2026-10-31T00:00:00Z');

      await service.list({
        entityType: 'story',
        entityId: 'story-9',
        actorId: 'admin-1',
        from,
        to,
      });

      expect(query.conditions).toEqual([
        ['event.entityType = :entityType', { entityType: 'story' }],
        ['event.entityId = :entityId', { entityId: 'story-9' }],
        ['event.actorId = :actorId', { actorId: 'admin-1' }],
        ['event.occurredAt >= :from', { from }],
        ['event.occurredAt <= :to', { to }],
      ]);
    });

    it('matches an action exactly', async () => {
      const { query, service } = build();

      await service.list({ action: 'user.created' });

      expect(query.conditions).toEqual([
        ['event.action = :action', { action: 'user.created' }],
      ]);
    });

    it('matches every action under a prefix that ends in a dot', async () => {
      const { query, service } = build();

      await service.list({ action: 'user.' });

      expect(query.conditions).toEqual([
        ['event.action LIKE :actionPrefix', { actionPrefix: 'user.%' }],
      ]);
    });

    it('does not let a prefix act as a wildcard pattern', async () => {
      const { query, service } = build();

      await service.list({ action: '%_.' });

      expect(query.conditions[0][1]).toEqual({ actionPrefix: '\\%\\_.%' });
    });
  });
});
