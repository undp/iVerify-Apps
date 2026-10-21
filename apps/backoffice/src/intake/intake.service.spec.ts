import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Caller } from '../common/caller';
import { Intake } from '../database/entities/intake.entity';
import { formatIntakeId, IntakeService } from './intake.service';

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
  let counters: { next: jest.Mock };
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
    counters = { next: jest.fn().mockResolvedValue(412) };
    audit = { record: jest.fn() };
    service = new IntakeService(
      repo as never,
      counters as never,
      audit as never,
    );
  });

  describe('receive', () => {
    beforeEach(() => {
      repo.findOne.mockResolvedValue(null);
    });

    it('creates a new intake with the next Intake ID of the year', async () => {
      const year = new Date().getUTCFullYear();
      const { intake: saved, created } = await service.receive({
        channel: 'Website',
        url: ' https://www.example.com/post?utm_source=x ',
        content: ' Is this true? ',
        email: 'Person@Example.org',
      });

      expect(created).toBe(true);
      expect(counters.next).toHaveBeenCalledWith(`intake-${year}`, manager);
      expect(saved).toMatchObject({
        intakeId: `INTAKE-${year}-0412`,
        channel: 'website',
        url: 'https://www.example.com/post?utm_source=x',
        normalisedUrl: 'example.com/post',
        description: 'Is this true?',
        senderEmail: 'person@example.org',
        attachmentUrls: [],
        state: 'new',
      });
      expect(saved.receivedAt).toBeInstanceOf(Date);
    });

    it('accepts content only, or attachments only', async () => {
      await expect(
        service.receive({ channel: 'radio', content: 'Heard on the radio' }),
      ).resolves.toMatchObject({ created: true });
      await expect(
        service.receive({
          channel: 'website',
          attachmentUrls: ['https://files.example.com/a.png'],
        }),
      ).resolves.toMatchObject({ created: true });
    });

    it('refuses a request with nothing to check', async () => {
      await expect(service.receive({ channel: 'website' })).rejects.toThrow(
        /at least a url, some content or an attachment/,
      );
      await expect(
        service.receive({ channel: 'website', content: '   ', url: ' ' }),
      ).rejects.toThrow(BadRequestException);
    });

    it.each(['', 'X', '1abc', 'with space', 'UPPER_ok?', 'a'.repeat(31)])(
      'refuses the channel %p',
      async (channel) => {
        await expect(
          service.receive({ channel, content: 'text' }),
        ).rejects.toThrow(/channel/);
      },
    );

    it('refuses a url that is not a web address and attachments that are not', async () => {
      await expect(
        service.receive({ channel: 'website', url: 'not a link' }),
      ).rejects.toThrow(/url must be a web address/);
      await expect(
        service.receive({
          channel: 'website',
          content: 'x',
          attachmentUrls: ['ftp://files.example.com/a'],
        }),
      ).rejects.toThrow(/Every attachment/);
    });

    it('refuses too many attachments and text that is too long', async () => {
      await expect(
        service.receive({
          channel: 'website',
          attachmentUrls: Array.from(
            { length: 21 },
            (_, i) => `https://f.example.com/${i}`,
          ),
        }),
      ).rejects.toThrow(/At most 20/);
      await expect(
        service.receive({ channel: 'website', content: 'x'.repeat(20001) }),
      ).rejects.toThrow(/at most 20000/);
    });

    it('drops an email that is not usable instead of failing the intake', async () => {
      const { intake: saved } = await service.receive({
        channel: 'website',
        content: 'x',
        email: 'not-an-email',
      });
      expect(saved.senderEmail).toBeNull();
    });

    it('uses the arrival time when the received time is in the future, and refuses an invalid date', async () => {
      const future = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
      const { intake: saved } = await service.receive({
        channel: 'website',
        content: 'x',
        receivedAt: future,
      });
      expect(saved.receivedAt.getTime()).toBeLessThan(future.getTime());

      const past = new Date('2026-01-05T10:00:00Z');
      const { intake: older } = await service.receive({
        channel: 'radio',
        content: 'x',
        receivedAt: past,
      });
      expect(older.receivedAt).toEqual(past);

      await expect(
        service.receive({
          channel: 'website',
          content: 'x',
          receivedAt: new Date('nonsense'),
        }),
      ).rejects.toThrow(/not a valid date/);
    });

    it('answers a retry with the intake it already created', async () => {
      repo.findOne.mockResolvedValue(intake({ id: 'first' }));
      const result = await service.receive({
        channel: 'whatsapp',
        content: 'x',
        externalReference: 'wamid.123',
      });
      expect(result).toEqual({
        intake: expect.objectContaining({ id: 'first' }),
        created: false,
      });
      expect(repo.findOne).toHaveBeenCalledWith({
        where: { channel: 'whatsapp', externalReference: 'wamid.123' },
      });
      expect(counters.next).not.toHaveBeenCalled();
    });

    it('recognises a copy that arrived at the same moment through the unique key', async () => {
      repo.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(intake({ id: 'winner' }));
      manager.save.mockRejectedValue({ driverError: { code: '23505' } });

      const result = await service.receive({
        channel: 'whatsapp',
        content: 'x',
        externalReference: 'wamid.123',
      });
      expect(result.created).toBe(false);
      expect(result.intake.id).toBe('winner');
    });

    it('passes on other database errors', async () => {
      manager.save.mockRejectedValue(new Error('disk full'));
      await expect(
        service.receive({ channel: 'website', content: 'x' }),
      ).rejects.toThrow('disk full');
    });
  });

  describe('get', () => {
    it('says when the newest intake of a channel was received, or null', async () => {
      const when = new Date('2026-10-01T08:00:00Z');
      repo.findOne.mockResolvedValueOnce({ id: 'i1', receivedAt: when });
      await expect(service.latestReceivedAt(' Radio ')).resolves.toEqual(when);
      expect(repo.findOne.mock.calls.at(-1)?.[0]).toMatchObject({
        where: { channel: 'radio' },
        order: { receivedAt: 'DESC' },
      });
      repo.findOne.mockResolvedValueOnce(null);
      await expect(service.latestReceivedAt('radio')).resolves.toBeNull();
    });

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

describe('formatIntakeId', () => {
  it('pads the number to four digits', () => {
    expect(formatIntakeId(2026, 1)).toBe('INTAKE-2026-0001');
    expect(formatIntakeId(2026, 42)).toBe('INTAKE-2026-0042');
    expect(formatIntakeId(2026, 999)).toBe('INTAKE-2026-0999');
    expect(formatIntakeId(2026, 9999)).toBe('INTAKE-2026-9999');
  });

  it('does not limit how many intakes a year can have', () => {
    expect(formatIntakeId(2026, 10000)).toBe('INTAKE-2026-10000');
    expect(formatIntakeId(2026, 12345)).toBe('INTAKE-2026-12345');
    expect(formatIntakeId(2027, 1234567)).toBe('INTAKE-2027-1234567');
  });

  it('is found again by get(), which recognises any number of digits', async () => {
    const findOne = jest.fn().mockResolvedValue({ id: 'x' });
    const service = new IntakeService(
      { findOne } as never,
      {} as never,
      {} as never,
    );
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
