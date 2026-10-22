import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Caller } from '../common/caller';
import { Intake } from '@iverify/backoffice-db';
import { IntakeService } from './intake.service';

const intake = (overrides: Partial<Intake> = {}): Intake =>
  ({
    id: '66666666-6666-4666-8666-666666666666',
    intakeId: 'INTAKE-2026-0001',
    channel: 'website',
    state: 'new',
    normalisedUrl: 'example.com/post',
    ...overrides,
  }) as Intake;

const by: Caller = {
  user: {
    id: 'sup-1',
    email: 'sup@example.org',
    name: 'Supervisor',
    roleId: 'role-1',
    roleName: 'Supervisor',
    permissions: ['intake.reject'],
    mustChangePassword: false,
  },
  ip: '203.0.113.7',
};

describe('IntakeService', () => {
  let stored: Intake | null;
  let manager: {
    create: jest.Mock;
    save: jest.Mock;
    update: jest.Mock;
  };
  let query: Record<string, jest.Mock>;
  let repo: {
    findOne: jest.Mock;
    createQueryBuilder: jest.Mock;
    manager: object;
  };
  let audit: { record: jest.Mock };
  let service: IntakeService;

  beforeEach(() => {
    stored = intake();
    manager = {
      create: jest.fn((_e: unknown, data: object) => data),
      save: jest.fn((data: object) =>
        Promise.resolve({ id: 'new-id', ...data }),
      ),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    query = {};
    for (const name of [
      'andWhere',
      'where',
      'orderBy',
      'addOrderBy',
      'take',
      'skip',
    ]) {
      query[name] = jest.fn(() => query);
    }
    query.getManyAndCount = jest.fn().mockResolvedValue([[], 0]);
    query.getMany = jest.fn().mockResolvedValue([]);
    repo = {
      findOne: jest.fn(() => Promise.resolve(stored)),
      createQueryBuilder: jest.fn(() => query),
      manager: {
        transaction: jest.fn((work: (m: object) => unknown) => work(manager)),
      },
    };
    audit = { record: jest.fn() };
    service = new IntakeService(repo as never, audit as never);
  });

  describe('get', () => {
    it('finds by database ID, or by Intake ID in any case', async () => {
      await service.get('0b0e2e6e-0000-4000-8000-000000000000');
      expect(repo.findOne).toHaveBeenLastCalledWith({
        where: { id: '0b0e2e6e-0000-4000-8000-000000000000' },
      });
      await service.get(' intake-2026-0412 ');
      expect(repo.findOne).toHaveBeenLastCalledWith({
        where: { intakeId: 'INTAKE-2026-0412' },
      });
    });

    it('says when there is none', async () => {
      stored = null;
      await expect(service.get('x')).rejects.toThrow(NotFoundException);
    });

    it('treats an ID that is neither a UUID nor an Intake ID as not found, without asking the database', async () => {
      repo.findOne.mockClear();
      await expect(service.get('abc')).rejects.toThrow(NotFoundException);
      expect(repo.findOne).not.toHaveBeenCalled();
    });
  });

  describe('list', () => {
    it('filters, and escapes search characters that mean something to LIKE', async () => {
      await service.list(
        { state: 'rejected', channel: ' Radio ', search: '50%_off' },
        { limit: 10, offset: 20 },
      );
      expect(query.andWhere).toHaveBeenCalledWith('intake.state = :state', {
        state: 'rejected',
      });
      expect(query.andWhere).toHaveBeenCalledWith('intake.channel = :channel', {
        channel: 'radio',
      });
      expect(query.andWhere.mock.calls.at(-1)[1]).toEqual({
        search: '%50\\%\\_off%',
      });
      expect(query.take).toHaveBeenCalledWith(10);
      expect(query.skip).toHaveBeenCalledWith(20);
      expect(query.orderBy).toHaveBeenCalledWith('intake.receivedAt', 'DESC');
    });
  });

  describe('similar', () => {
    it('finds other intakes with the same normalised link', async () => {
      await service.similar('66666666-6666-4666-8666-666666666666');
      expect(query.where).toHaveBeenCalledWith('other.normalisedUrl = :url', {
        url: 'example.com/post',
      });
      expect(query.andWhere).toHaveBeenCalledWith('other.id <> :id', {
        id: '66666666-6666-4666-8666-666666666666',
      });
    });

    it('finds nothing for an intake without a link', async () => {
      stored = intake({ normalisedUrl: null });
      await expect(
        service.similar('66666666-6666-4666-8666-666666666666'),
      ).resolves.toEqual([]);
      expect(repo.createQueryBuilder).not.toHaveBeenCalled();
    });
  });

  describe('reject', () => {
    it('marks it rejected with who, when and why, and records it', async () => {
      await service.reject(
        '66666666-6666-4666-8666-666666666666',
        '  Not a factual claim ',
        by,
      );

      const [, where, data] = manager.update.mock.calls[0];
      expect(where).toEqual({
        id: '66666666-6666-4666-8666-666666666666',
        state: 'new',
      });
      expect(data).toMatchObject({
        state: 'rejected',
        decidedById: 'sup-1',
        decidedByName: 'Supervisor',
        rejectionReason: 'Not a factual claim',
      });
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        action: 'intake.rejected',
        entityType: 'intake',
        entityId: '66666666-6666-4666-8666-666666666666',
        reason: 'Not a factual claim',
        changes: { intakeId: 'INTAKE-2026-0001', channel: 'website' },
      });
      expect(audit.record.mock.calls[0][1]).toBe(manager);
    });

    it.each([[undefined], [null], ['   ']])(
      'rejects without a reason (%p): the reason is optional',
      async (reason) => {
        await service.reject(
          '66666666-6666-4666-8666-666666666666',
          reason as never,
          by,
        );
        expect(manager.update.mock.calls[0][2]).toMatchObject({
          state: 'rejected',
          rejectionReason: null,
        });
        expect(audit.record.mock.calls[0][0].reason).toBeNull();
      },
    );

    it('limits the length of a reason that is given', async () => {
      await expect(
        service.reject(
          '66666666-6666-4666-8666-666666666666',
          'x'.repeat(1001),
          by,
        ),
      ).rejects.toThrow(/at most 1000/);
      expect(manager.update).not.toHaveBeenCalled();
    });

    it('refuses an intake that has been decided', async () => {
      stored = intake({ state: 'admitted' });
      await expect(
        service.reject('66666666-6666-4666-8666-666666666666', 'why', by),
      ).rejects.toThrow(/already been admitted/);
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('loses cleanly when someone else decided at the same moment (restore too)', async () => {
      stored = intake({ state: 'rejected' });
      manager.update.mockResolvedValue({ affected: 0 });
      await expect(
        service.restore('66666666-6666-4666-8666-666666666666', by),
      ).rejects.toThrow(ConflictException);
      expect(audit.record).not.toHaveBeenCalled();
      stored = intake();

      manager.update.mockResolvedValue({ affected: 0 });
      await expect(
        service.reject('66666666-6666-4666-8666-666666666666', 'why', by),
      ).rejects.toThrow(ConflictException);
      expect(audit.record).not.toHaveBeenCalled();
    });
  });
  describe('restore', () => {
    it('puts a rejected intake back among the new ones and records what the rejection said', async () => {
      stored = intake({
        state: 'rejected',
        decidedByName: 'Supervisor',
        rejectionReason: 'Not a factual claim',
      });
      await service.restore('66666666-6666-4666-8666-666666666666', by);

      const [, where, data] = manager.update.mock.calls[0];
      expect(where).toEqual({
        id: '66666666-6666-4666-8666-666666666666',
        state: 'rejected',
      });
      expect(data).toEqual({
        state: 'new',
        decidedAt: null,
        decidedById: null,
        decidedByName: null,
        rejectionReason: null,
      });
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        action: 'intake.restored',
        entityId: '66666666-6666-4666-8666-666666666666',
        changes: {
          intakeId: 'INTAKE-2026-0001',
          rejectedBy: 'Supervisor',
          rejectionReason: 'Not a factual claim',
        },
      });
    });

    it('refuses an intake that is not rejected', async () => {
      await expect(
        service.restore('66666666-6666-4666-8666-666666666666', by),
      ).rejects.toThrow(/has not been rejected/);
      expect(manager.update).not.toHaveBeenCalled();
    });
  });
  describe('admitInto', () => {
    const STORY = '11111111-1111-4111-8111-111111111111';
    let admitManager: { update: jest.Mock };

    beforeEach(() => {
      admitManager = { update: jest.fn().mockResolvedValue({ affected: 1 }) };
    });

    it('admits exactly the intakes it is given, each only if it is still new', async () => {
      const second = intake({
        id: '88888888-8888-4888-8888-888888888888',
        intakeId: 'INTAKE-2026-0002',
      });
      await service.admitInto(
        [intake(), second],
        STORY,
        by,
        admitManager as never,
      );

      expect(admitManager.update).toHaveBeenCalledTimes(2);
      expect(admitManager.update).toHaveBeenCalledWith(
        Intake,
        { id: '66666666-6666-4666-8666-666666666666', state: 'new' },
        expect.objectContaining({
          state: 'admitted',
          storyId: STORY,
          decidedById: 'sup-1',
          decidedByName: 'Supervisor',
        }),
      );
      expect(admitManager.update).toHaveBeenCalledWith(
        Intake,
        { id: '88888888-8888-4888-8888-888888888888', state: 'new' },
        expect.objectContaining({ state: 'admitted', storyId: STORY }),
      );
    });

    it('does not pull in other intakes that sent the same link', async () => {
      await service.admitInto([intake()], STORY, by, admitManager as never);
      expect(admitManager.update).toHaveBeenCalledTimes(1);
    });

    it('fails, naming the intake, when someone else decided one first', async () => {
      admitManager.update
        .mockResolvedValueOnce({ affected: 1 })
        .mockResolvedValueOnce({ affected: 0 });
      await expect(
        service.admitInto(
          [intake(), intake({ intakeId: 'INTAKE-2026-0002' })],
          STORY,
          by,
          admitManager as never,
        ),
      ).rejects.toThrow(/INTAKE-2026-0002 has already been decided/);
    });
  });

  describe('forStory', () => {
    it('finds the intakes of the stories, oldest first, and nothing for no stories', async () => {
      await service.forStory(['s1', 's2']);
      expect(query.where).toHaveBeenCalledWith(
        'intake.storyId IN (:...storyIds)',
        { storyIds: ['s1', 's2'] },
      );
      expect(query.orderBy).toHaveBeenCalledWith('intake.receivedAt', 'ASC');

      repo.createQueryBuilder.mockClear();
      await expect(service.forStory([])).resolves.toEqual([]);
      expect(repo.createQueryBuilder).not.toHaveBeenCalled();
    });
  });
});

describe('IntakeService.get with Intake IDs', () => {
  it('recognises an Intake ID with any number of digits', async () => {
    const findOne = jest.fn().mockResolvedValue({ id: 'x' });
    const service = new IntakeService({ findOne } as never, {} as never);
    for (const id of [
      'INTAKE-2026-0001',
      'INTAKE-2026-9999',
      'INTAKE-2026-10000',
      'INTAKE-2026-123456',
      ' intake-2026-0001 ',
    ]) {
      await service.get(id);
      expect(findOne).toHaveBeenLastCalledWith({
        where: { intakeId: id.trim().toUpperCase() },
      });
    }
  });
});
