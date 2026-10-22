import { InboxService } from './inbox.service';

describe('InboxService', () => {
  let repo: {
    insert: jest.Mock;
    delete: jest.Mock;
    find: jest.Mock;
    count: jest.Mock;
    update: jest.Mock;
  };
  let service: InboxService;
  const facts = {
    storyNumber: 'STORY-2026-001',
    storyTitle: 'Water',
    byName: 'Sam',
  };

  beforeEach(() => {
    repo = {
      insert: jest.fn().mockResolvedValue(undefined),
      delete: jest.fn().mockResolvedValue(undefined),
      find: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
      update: jest.fn().mockResolvedValue(undefined),
    };
    service = new InboxService(repo as never);
  });

  describe('notify', () => {
    it('tells each person once, with the facts, and nothing missing becomes null', async () => {
      await service.notify(['u1', 'u2', 'u1', ''], 'story_assigned', facts);
      expect(repo.insert).toHaveBeenCalledWith([
        { userId: 'u1', kind: 'story_assigned', payload: { ...facts } },
        { userId: 'u2', kind: 'story_assigned', payload: { ...facts } },
      ]);
      await service.notify(['u3'], 'story_returned', {
        ...facts,
        byName: undefined,
        remark: 'More sources',
      });
      expect(repo.insert.mock.calls[1][0][0].payload).toMatchObject({
        byName: null,
        remark: 'More sources',
      });
    });

    it('does nothing when there is nobody to tell', async () => {
      await service.notify([], 'story_assigned', facts);
      expect(repo.insert).not.toHaveBeenCalled();
    });

    it('clears out what is older than 90 days for those people', async () => {
      await service.notify(['u1'], 'story_assigned', facts);
      const where = repo.delete.mock.calls[0][0];
      const cutoff = where.createdAt.value as Date;
      const age = Date.now() - cutoff.getTime();
      expect(age).toBeGreaterThan(89 * 24 * 3600 * 1000);
      expect(age).toBeLessThan(91 * 24 * 3600 * 1000);
    });

    it('only logs when it cannot save, so the work that made it goes on', async () => {
      repo.insert.mockRejectedValue(new Error('disk full'));
      await expect(
        service.notify(['u1'], 'story_assigned', facts),
      ).resolves.toBeUndefined();
    });
  });

  describe('list', () => {
    it('gives the newest first and the number not yet read', async () => {
      repo.find.mockResolvedValue([{ id: 'n1' }]);
      repo.count.mockResolvedValue(4);
      const page = await service.list('u1', 10);
      expect(page).toEqual({ items: [{ id: 'n1' }], unreadCount: 4 });
      expect(repo.find).toHaveBeenCalledWith({
        where: { userId: 'u1' },
        order: { createdAt: 'DESC' },
        take: 10,
      });
    });

    it('keeps the page size sensible', async () => {
      await service.list('u1', 100000);
      expect(repo.find.mock.calls[0][0].take).toBe(100);
      await service.list('u1', 0);
      expect(repo.find.mock.calls[1][0].take).toBe(30);
      await service.list('u1');
      expect(repo.find.mock.calls[2][0].take).toBe(30);
    });
  });

  describe('marking as read', () => {
    it("marks only the person's own notification", async () => {
      await service.markRead('u1', 'n1');
      const [where, changes] = repo.update.mock.calls[0];
      expect(where).toMatchObject({ id: 'n1', userId: 'u1' });
      expect(changes.readAt).toBeInstanceOf(Date);
    });

    it("marks all of theirs, and no one else's", async () => {
      await service.markAllRead('u1');
      expect(repo.update.mock.calls[0][0]).toMatchObject({ userId: 'u1' });
    });
  });
});
