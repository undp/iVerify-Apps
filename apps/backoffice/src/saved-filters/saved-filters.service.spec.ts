import { BadRequestException, NotFoundException } from '@nestjs/common';
import { SavedFilter } from '@iverify/backoffice-db';
import { Caller } from '../common/caller';
import { SavedFiltersService } from './saved-filters.service';

const A = '11111111-1111-4111-8111-111111111111';
const NEW_ID = '33333333-3333-4333-8333-333333333333';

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

const saved = (over: Partial<SavedFilter> = {}) =>
  ({
    id: A,
    scope: 'story',
    colour: '#2e7d32',
    filters: { status: 'PUBLISHED' },
    position: 1,
    ...over,
  }) as SavedFilter;

describe('SavedFiltersService', () => {
  let stored: SavedFilter[];
  let manager: Record<string, jest.Mock>;
  let repo: Record<string, jest.Mock | object>;
  let translations: Record<string, jest.Mock>;
  let audit: { record: jest.Mock };
  let service: SavedFiltersService;

  beforeEach(() => {
    stored = [saved()];
    manager = {
      createQueryBuilder: jest.fn(() => {
        const builder = {
          select: jest.fn(() => builder),
          where: jest.fn(() => builder),
          getRawOne: jest.fn().mockResolvedValue({ max: 4 }),
        };
        return builder;
      }),
      create: jest.fn((_entity: unknown, data: object) => data),
      save: jest.fn((data: object) => {
        const made = { id: NEW_ID, ...data } as SavedFilter;
        stored.push(made);
        return Promise.resolve(made);
      }),
      update: jest.fn(),
      delete: jest.fn(),
      query: jest.fn(),
    };
    repo = {
      find: jest.fn(() => Promise.resolve(stored)),
      findOne: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(stored.find((s) => s.id === where.id) ?? null),
      ),
      manager: {
        transaction: jest.fn((work: (m: object) => unknown) => work(manager)),
      },
    };
    translations = {
      resolve: jest.fn(() =>
        Promise.resolve({ get: () => ({ name: 'Published' }) }),
      ),
      forAdmin: jest.fn(() => Promise.resolve(new Map())),
      ownTexts: jest.fn().mockResolvedValue({ en: { name: 'Published' } }),
      apply: jest.fn(),
      removeAll: jest.fn(),
    };
    audit = { record: jest.fn() };
    service = new SavedFiltersService(
      repo as never,
      translations as never,
      audit as never,
    );
  });

  const input = (over: Record<string, unknown> = {}) => ({
    scope: 'story' as const,
    colour: '#2E7D32',
    filters: { status: 'PUBLISHED', channel: 'whatsapp' },
    translations: [{ languageCode: 'en', name: 'Published on WhatsApp' }],
    ...over,
  });

  describe('create', () => {
    it('adds it at the end of its own list, with the colour in lower case, an English name, and records it', async () => {
      await service.create(input(), by);
      expect(manager.create).toHaveBeenCalledWith(SavedFilter, {
        scope: 'story',
        colour: '#2e7d32',
        filters: { status: 'PUBLISHED', channel: 'whatsapp' },
        position: 5,
      });
      expect(translations.apply).toHaveBeenCalledWith(
        'saved_filter',
        NEW_ID,
        [{ languageCode: 'en', fields: { name: 'Published on WhatsApp' } }],
        { requiredInEnglish: ['name'], maxLength: { name: 100, value: 200 } },
        manager,
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'saved_filter.created',
          entityType: 'saved_filter',
          entityId: NEW_ID,
        }),
        manager,
      );
    });

    it('starts the list at 1 when there is none yet', async () => {
      (manager.createQueryBuilder as jest.Mock).mockReturnValue({
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getRawOne: jest.fn().mockResolvedValue({ max: null }),
      });
      await service.create(input({ scope: 'intake', filters: { q: 'x' } }), by);
      expect(manager.create).toHaveBeenCalledWith(
        SavedFilter,
        expect.objectContaining({ scope: 'intake', position: 1 }),
      );
    });

    it('drops empty filters, and refuses to save nothing', async () => {
      await service.create(input({ filters: { status: 'DONE', q: '  ' } }), by);
      expect(manager.create).toHaveBeenCalledWith(
        SavedFilter,
        expect.objectContaining({ filters: { status: 'DONE' } }),
      );
      await expect(
        service.create(input({ filters: { q: '' } }), by),
      ).rejects.toThrow(BadRequestException);
    });

    it('keeps the flag of the Stories list, and the Intake list does not have it', async () => {
      await service.create(input({ filters: { flag: 'sensitive' } }), by);
      expect(manager.create).toHaveBeenCalledWith(
        SavedFilter,
        expect.objectContaining({ filters: { flag: 'sensitive' } }),
      );
      await expect(
        service.create(
          input({ scope: 'intake', filters: { flag: 'sensitive' } }),
          by,
        ),
      ).rejects.toThrow(/flag is not a filter of the intake list/);
      await expect(
        service.create(input({ filters: { flag: 'foo' } }), by),
      ).rejects.toThrow(/flag must be sensitive or manipulation/);
    });

    it('refuses a filter the list does not have, a bad colour, a bad period or date, and both a period and dates', async () => {
      // the Intake list has no status filter
      await expect(
        service.create(input({ scope: 'intake' }), by),
      ).rejects.toThrow(/status is not a filter of the intake list/);
      await expect(
        service.create(input({ colour: 'green' }), by),
      ).rejects.toThrow(/hex colour/);
      await expect(
        service.create(input({ filters: { period: 'decade' } }), by),
      ).rejects.toThrow(/period must be one of/);
      await expect(
        service.create(input({ filters: { from: '15/10/2026' } }), by),
      ).rejects.toThrow(/must be a date/);
      await expect(
        service.create(
          input({ filters: { period: 'week', from: '2026-10-01' } }),
          by,
        ),
      ).rejects.toThrow(/not both/);
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('keeps a verdict among the filters of the Stories list', async () => {
      await service.create(input({ filters: { verdict: 'v1' } }), by);
      expect(manager.create).toHaveBeenCalledWith(
        SavedFilter,
        expect.objectContaining({ filters: { verdict: 'v1' } }),
      );
    });

    it('keeps a relative period as it is, so it stays the last week whenever the filter is used', async () => {
      await service.create(input({ filters: { period: 'week' } }), by);
      expect(manager.create).toHaveBeenCalledWith(
        SavedFilter,
        expect.objectContaining({ filters: { period: 'week' } }),
      );
    });
  });

  describe('update', () => {
    it('changes the colour and the names, and records both', async () => {
      await service.update(
        A,
        {
          colour: '#C62828',
          translations: [{ languageCode: 'fr', name: 'Publiées' }],
        },
        by,
      );
      expect(manager.update).toHaveBeenCalledWith(
        SavedFilter,
        { id: A },
        { colour: '#c62828' },
      );
      expect(translations.apply).toHaveBeenCalled();
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'saved_filter.updated' }),
        manager,
      );
    });

    it('does nothing, and records nothing, when nothing changed', async () => {
      await service.update(A, { colour: '#2e7d32' }, by);
      expect(manager.update).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('says so for one that does not exist', async () => {
      await expect(
        service.update(NEW_ID, { colour: '#c62828' }, by),
      ).rejects.toThrow(NotFoundException);
      await expect(service.update('nope', {}, by)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('remove', () => {
    it('removes it with its names, closes the gap in its own list and records it', async () => {
      await expect(service.remove(A, by)).resolves.toBe(true);
      expect(translations.removeAll).toHaveBeenCalledWith(
        'saved_filter',
        A,
        manager,
      );
      expect(manager.delete).toHaveBeenCalledWith(SavedFilter, { id: A });
      expect(manager.query).toHaveBeenCalledWith(
        expect.stringContaining('"scope" = $1'),
        ['story'],
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'saved_filter.deleted',
          changes: expect.objectContaining({ name: 'Published' }),
        }),
        manager,
      );
    });
  });

  describe('list', () => {
    it('lists one scope or both, in order, with the name in the language asked for', async () => {
      const views = await service.list('story', 'fr');
      expect(repo.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: { scope: 'story' } }),
      );
      expect(translations.resolve).toHaveBeenCalledWith(
        'saved_filter',
        [A],
        'fr',
      );
      expect(views[0].name).toBe('Published');
      await service.list();
      expect(repo.find).toHaveBeenLastCalledWith(
        expect.objectContaining({ where: {} }),
      );
    });
  });

  describe('namesUsing', () => {
    const builder = (found: SavedFilter[]) => {
      const query: Record<string, jest.Mock> = {};
      for (const name of ['where', 'andWhere', 'orderBy']) {
        query[name] = jest.fn(() => query);
      }
      query.getMany = jest.fn().mockResolvedValue(found);
      (repo as { createQueryBuilder: jest.Mock }).createQueryBuilder = jest.fn(
        () => query,
      );
      return query;
    };

    it('asks for the filters of the Stories list that hold the id under that name, and gives their names', async () => {
      const query = builder([saved(), saved({ id: NEW_ID, position: 2 })]);
      translations.resolve.mockResolvedValue(
        new Map([
          [A, { name: 'Misleading claims' }],
          [NEW_ID, { name: 'Weekly check' }],
        ]),
      );
      await expect(service.namesUsing('verdict', 'v1')).resolves.toEqual([
        'Misleading claims',
        'Weekly check',
      ]);
      expect(query.where).toHaveBeenCalledWith('saved.scope = :scope', {
        scope: 'story',
      });
      expect(query.andWhere).toHaveBeenCalledWith(
        'saved.filters ->> :key = :id',
        {
          key: 'verdict',
          id: 'v1',
        },
      );
    });

    it('gives nothing, without looking for names, when no filter uses it', async () => {
      builder([]);
      await expect(service.namesUsing('category', 'c1')).resolves.toEqual([]);
      expect(translations.resolve).not.toHaveBeenCalled();
    });

    it('still names a filter that has no name in the default language', async () => {
      builder([saved()]);
      translations.resolve.mockResolvedValue(new Map([[A, {}]]));
      await expect(service.namesUsing('category', 'c1')).resolves.toEqual([
        'a filter without a name',
      ]);
    });
  });
});
