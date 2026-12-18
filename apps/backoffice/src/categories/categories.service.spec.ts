import { ConflictException, NotFoundException } from '@nestjs/common';
import { Caller } from '../common/caller';
import { Category } from '@iverify/backoffice-db';
import { CategoriesService } from './categories.service';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

const category = (id: string, position: number) =>
  ({ id, position }) as Category;

const by: Caller = {
  user: {
    id: 'admin-1',
    email: 'admin@example.org',
    name: 'Admin',
    roleId: 'r1',
    roleName: 'Admin',
    permissions: ['config.manage'],
    mustChangePassword: false,
  },
  ip: '203.0.113.7',
};

describe('CategoriesService', () => {
  let stored: Category[];
  let manager: Record<string, jest.Mock>;
  let repo: Record<string, jest.Mock | object>;
  let translations: Record<string, jest.Mock>;
  let audit: { record: jest.Mock };
  let savedFilters: { namesUsing: jest.Mock };
  let service: CategoriesService;

  beforeEach(() => {
    stored = [category(A, 1), category(B, 2)];
    manager = {
      maximum: jest.fn().mockResolvedValue(2),
      create: jest.fn((_e: unknown, data: object) => data),
      save: jest.fn((data: object) => {
        const saved = { id: '33333333-3333-4333-8333-333333333333', ...data };
        stored.push(saved as Category);
        return Promise.resolve(saved);
      }),
      update: jest.fn(),
      delete: jest.fn(),
      query: jest.fn(),
    };
    repo = {
      find: jest.fn(() => Promise.resolve(stored)),
      findOne: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(stored.find((c) => c.id === where.id) ?? null),
      ),
      manager: {
        transaction: jest.fn((work: (m: object) => unknown) => work(manager)),
      },
    };
    translations = {
      resolve: jest.fn(() =>
        Promise.resolve({ get: () => ({ name: 'Health', description: '' }) }),
      ),
      forAdmin: jest.fn(() => Promise.resolve(new Map())),
      ownTexts: jest.fn().mockResolvedValue({ en: { name: 'Health' } }),
      apply: jest.fn(),
      removeAll: jest.fn(),
    };
    audit = { record: jest.fn() };
    savedFilters = { namesUsing: jest.fn().mockResolvedValue([]) };
    service = new CategoriesService(
      repo as never,
      translations as never,
      audit as never,
      savedFilters as never,
    );
  });

  describe('create', () => {
    it('adds the category at the end, needs an English name, and records it', async () => {
      await service.create(
        { translations: [{ languageCode: 'en', name: 'Elections' }] },
        by,
      );
      expect(manager.create).toHaveBeenCalledWith(Category, { position: 3 });
      expect(translations.apply).toHaveBeenCalledWith(
        'category',
        '33333333-3333-4333-8333-333333333333',
        [
          {
            languageCode: 'en',
            fields: { name: 'Elections', description: undefined },
          },
        ],
        {
          requiredInEnglish: ['name'],
          maxLength: { name: 100, description: 500 },
          unique: { field: 'name', message: expect.any(Function) },
        },
        manager,
      );
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        action: 'category.created',
        entityType: 'category',
        changes: { texts: { en: { name: [null, 'Elections'] } } },
      });
    });
  });

  describe('update', () => {
    it('saves only the texts that changed and records them', async () => {
      await service.update(
        A,
        {
          translations: [
            { languageCode: 'en', name: 'Health' },
            { languageCode: 'fr', name: 'Santé' },
          ],
        },
        by,
      );
      expect(translations.apply.mock.calls[0][2]).toEqual([
        { languageCode: 'fr', fields: { name: 'Santé' } },
      ]);
      expect(audit.record.mock.calls[0][0].changes).toEqual({
        texts: { fr: { name: [null, 'Santé'] } },
      });
    });

    it('does nothing when the texts are the same', async () => {
      await service.update(
        A,
        { translations: [{ languageCode: 'en', name: 'Health' }] },
        by,
      );
      expect(repo.manager['transaction']).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('says when the category does not exist, also for something that is not an ID', async () => {
      await expect(service.update('abc', {}, by)).rejects.toThrow(
        NotFoundException,
      );
      await expect(
        service.update('44444444-4444-4444-8444-444444444444', {}, by),
      ).rejects.toThrow(/Category not found/);
    });
  });

  describe('reorder', () => {
    it('renumbers in the requested order and records the order', async () => {
      await service.reorder([B, A], by);
      expect(manager.update).toHaveBeenCalledWith(
        Category,
        { id: B },
        { position: 1 },
      );
      expect(manager.update).toHaveBeenCalledWith(
        Category,
        { id: A },
        { position: 2 },
      );
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        action: 'category.reordered',
        changes: { order: [B, A] },
      });
    });

    it('records nothing when the order is unchanged, and refuses a list that is not every category once', async () => {
      await service.reorder([A, B], by);
      expect(audit.record).not.toHaveBeenCalled();
      await expect(service.reorder([A], by)).rejects.toThrow(
        /every item exactly once/,
      );
    });
  });

  describe('remove', () => {
    it('removes the category and its texts, closes the gap and records what it was', async () => {
      await expect(service.remove(A, by)).resolves.toBe(true);
      expect(translations.removeAll).toHaveBeenCalledWith(
        'category',
        A,
        manager,
      );
      expect(manager.delete).toHaveBeenCalledWith(Category, { id: A });
      expect(manager.query).toHaveBeenCalledTimes(1);
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        action: 'category.deleted',
        changes: { name: 'Health' },
      });
    });

    it('is refused while a saved filter uses the category, and names the filters', async () => {
      savedFilters.namesUsing.mockResolvedValue(['Health claims']);
      await expect(service.remove(A, by)).rejects.toThrow(
        'Saved filters use this category (Health claims). Delete them first',
      );
      expect(savedFilters.namesUsing).toHaveBeenCalledWith('category', A);
      expect(manager.delete).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it.each(['23001', '23503'])(
      'says so when stories are filed under it (database error %s)',
      async (code) => {
        manager.delete.mockRejectedValue({ driverError: { code } });
        await expect(service.remove(A, by)).rejects.toThrow(ConflictException);
        await expect(service.remove(A, by)).rejects.toThrow(
          /Stories are filed under this category/,
        );
        expect(audit.record).not.toHaveBeenCalled();
      },
    );

    it('passes on other database errors, and says when the category is gone', async () => {
      manager.delete.mockRejectedValue(new Error('disk full'));
      await expect(service.remove(A, by)).rejects.toThrow('disk full');
      await expect(service.remove('abc', by)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('countStories', () => {
    it('counts the stories filed under the category, archived ones too', async () => {
      const query = {
        where: jest.fn().mockReturnThis(),
        getCount: jest.fn().mockResolvedValue(7),
      };
      (repo.manager as Record<string, unknown>)['createQueryBuilder'] = jest
        .fn()
        .mockReturnValue(query);
      await expect(service.countStories('cat-1')).resolves.toBe(7);
      expect(query.where).toHaveBeenCalledWith(
        'story.categoryId = :categoryId',
        { categoryId: 'cat-1' },
      );
    });
  });

  describe('list', () => {
    it('lists in order with the texts of the language asked for', async () => {
      const list = await service.list('fr');
      expect(translations.resolve).toHaveBeenCalledWith(
        'category',
        [A, B],
        'fr',
      );
      expect(list.map((v) => v.name)).toEqual(['Health', 'Health']);
    });
  });
});
