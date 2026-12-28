import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Caller } from '../common/caller';
import { solidPng } from '../media/image-info';
import { Verdict } from '@iverify/backoffice-db';
import { VerdictsService } from './verdicts.service';

const verdict = (
  id: string,
  position: number,
  overrides: Partial<Verdict> = {},
) =>
  ({
    id,
    position,
    iconUpdatedAt: null,
    colour: '#2e7d32',
    ...overrides,
  }) as Verdict;

const by: Caller = {
  user: {
    id: 'admin-1',
    email: 'admin@example.org',
    name: 'Admin',
    roleId: 'admin-role',
    roleName: 'Admin',
    permissions: ['config.manage'],
    mustChangePassword: false,
  },
  ip: '203.0.113.7',
};

describe('VerdictsService', () => {
  let stored: Verdict[];
  let manager: {
    maximum: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    update: jest.Mock;
    delete: jest.Mock;
    query: jest.Mock;
  };
  let repo: { find: jest.Mock; findOne: jest.Mock; manager: object };
  let translations: {
    resolve: jest.Mock;
    forAdmin: jest.Mock;
    ownTexts: jest.Mock;
    apply: jest.Mock;
    removeAll: jest.Mock;
  };
  let audit: { record: jest.Mock };
  let savedFilters: { namesUsing: jest.Mock };
  let service: VerdictsService;

  beforeEach(() => {
    stored = [verdict('a', 1), verdict('b', 2)];
    manager = {
      maximum: jest.fn().mockResolvedValue(2),
      create: jest.fn((_e: unknown, data: object) => data),
      save: jest.fn((data: object) => {
        const saved = { id: 'new', ...data };
        stored.push(saved as never);
        return Promise.resolve(saved);
      }),
      update: jest.fn(),
      delete: jest.fn(),
      query: jest.fn(),
    };
    repo = {
      find: jest.fn(() => Promise.resolve(stored)),
      findOne: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(stored.find((v) => v.id === where.id) ?? null),
      ),
      manager: {
        transaction: jest.fn((work: (m: object) => unknown) => work(manager)),
      },
    };
    translations = {
      resolve: jest.fn(() =>
        Promise.resolve({ get: () => ({ name: 'True' }) }),
      ),
      forAdmin: jest.fn(() => Promise.resolve(new Map())),
      ownTexts: jest.fn().mockResolvedValue({ en: { name: 'True' } }),
      apply: jest.fn(),
      removeAll: jest.fn(),
    };
    audit = { record: jest.fn() };
    savedFilters = { namesUsing: jest.fn().mockResolvedValue([]) };
    service = new VerdictsService(
      repo as never,
      translations as never,
      audit as never,
      savedFilters as never,
    );
  });

  describe('create', () => {
    const texts = [
      { languageCode: 'en', name: 'Satire', description: 'Meant as a joke' },
    ];

    it('puts the verdict last, lower-cases the colour and saves the texts with an audit event', async () => {
      await service.create({ colour: '#00897B', translations: texts }, by);

      expect(manager.create).toHaveBeenCalledWith(Verdict, {
        colour: '#00897b',
        position: 3,
      });
      expect(translations.apply).toHaveBeenCalledWith(
        'verdict',
        'new',
        [
          {
            languageCode: 'en',
            fields: { name: 'Satire', description: 'Meant as a joke' },
          },
        ],
        {
          requiredInEnglish: ['name', 'description'],
          maxLength: { name: 100, description: 500 },
          unique: { field: 'name', message: expect.any(Function) },
        },
        manager,
      );
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        action: 'verdict.created',
        entityType: 'verdict',
        entityId: 'new',
      });
    });

    it('starts at position 1 when there are no verdicts', async () => {
      manager.maximum.mockResolvedValue(null);
      await service.create({ colour: '#112233', translations: texts }, by);
      expect(manager.create).toHaveBeenCalledWith(
        Verdict,
        expect.objectContaining({ position: 1 }),
      );
    });

    it.each(['green', '#12345', '#1234567', '112233', '#12345g'])(
      'refuses the colour %p',
      async (colour) => {
        await expect(
          service.create({ colour, translations: texts }, by),
        ).rejects.toThrow(BadRequestException);
        expect(manager.save).not.toHaveBeenCalled();
      },
    );
  });

  describe('update', () => {
    it('records only what changed, with old and new values', async () => {
      await service.update('a', { colour: '#C62828' }, by);

      expect(manager.update).toHaveBeenCalledWith(
        Verdict,
        { id: 'a' },
        { colour: '#c62828' },
      );
      expect(audit.record.mock.calls[0][0].changes).toEqual({
        colour: ['#2e7d32', '#c62828'],
      });
      expect(translations.apply).not.toHaveBeenCalled();
    });

    it('saves only the changed texts and records them', async () => {
      await service.update(
        'a',
        {
          translations: [
            { languageCode: 'en', name: 'True' },
            { languageCode: 'fr', name: 'Vrai' },
          ],
        },
        by,
      );

      expect(translations.apply.mock.calls[0][2]).toEqual([
        { languageCode: 'fr', fields: { name: 'Vrai' } },
      ]);
      expect(audit.record.mock.calls[0][0].changes).toEqual({
        texts: { fr: { name: [null, 'Vrai'] } },
      });
    });

    it('does nothing at all when the same values are saved again', async () => {
      await service.update(
        'a',
        {
          colour: '#2e7d32',
          translations: [{ languageCode: 'en', name: 'True' }],
        },
        by,
      );
      expect(repo.manager['transaction']).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('says when the verdict does not exist', async () => {
      await expect(
        service.update('zzz', { colour: '#112233' }, by),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('icons', () => {
    const PNG = solidPng(96, 96, [0, 0, 0]);
    const SVG = Buffer.from(
      '<?xml version="1.0"?>\n<svg viewBox="0 0 8 8"><path d="M0 0h8v8z"/></svg>',
    );

    it('stores a PNG with its type and records the change', async () => {
      await service.setIcon('a', PNG, 'image/png', by);

      const [, where, data] = manager.update.mock.calls[0];
      expect(where).toEqual({ id: 'a' });
      expect(data).toMatchObject({ iconData: PNG, iconMimeType: 'image/png' });
      expect(data.iconUpdatedAt).toBeInstanceOf(Date);
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        action: 'verdict.icon_changed',
        changes: { type: 'image/png', bytes: PNG.length },
      });
    });

    it('accepts an SVG and ignores parameters on the type', async () => {
      await service.setIcon('a', SVG, 'Image/SVG+XML; charset=utf-8', by);
      expect(manager.update.mock.calls[0][2].iconMimeType).toBe(
        'image/svg+xml',
      );
    });

    it.each(['image/gif', 'text/html', 'application/pdf', ''])(
      'refuses the type %p',
      async (type) => {
        await expect(service.setIcon('a', PNG, type, by)).rejects.toThrow(
          /PNG, JPEG, WebP or SVG/,
        );
      },
    );

    it('refuses bytes that are not the image type claimed', async () => {
      await expect(
        service.setIcon('a', Buffer.from('not an image'), 'image/png', by),
      ).rejects.toThrow(/not a valid image\/png/);
      await expect(service.setIcon('a', PNG, 'image/jpeg', by)).rejects.toThrow(
        /not a valid/,
      );
    });

    it('refuses a picture that is not square or is under 96 px a side', async () => {
      await expect(
        service.setIcon('a', solidPng(120, 96, [0, 0, 0]), 'image/png', by),
      ).rejects.toThrow('The icon must be square');
      await expect(
        service.setIcon('a', solidPng(64, 64, [0, 0, 0]), 'image/png', by),
      ).rejects.toThrow('The icon must be at least 96 \u00d7 96 px');
      expect(manager.update).not.toHaveBeenCalled();
    });

    it('refuses an SVG that says it is not square, and takes one that does not say', async () => {
      await expect(
        service.setIcon(
          'a',
          Buffer.from('<svg viewBox="0 0 24 16"><path d="M0 0h1v1z"/></svg>'),
          'image/svg+xml',
          by,
        ),
      ).rejects.toThrow('The icon must be square');
      await expect(
        service.setIcon(
          'a',
          Buffer.from('<svg width="30" height="40"></svg>'),
          'image/svg+xml',
          by,
        ),
      ).rejects.toThrow('The icon must be square');
      await service.setIcon(
        'a',
        Buffer.from('<svg><path d="M0 0h1v1z"/></svg>'),
        'image/svg+xml',
        by,
      );
      expect(manager.update).toHaveBeenCalledTimes(1);
    });

    it('refuses a file of the right type that no picture can be read from', async () => {
      const header = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0,
      ]);
      await expect(
        service.setIcon('a', header, 'image/png', by),
      ).rejects.toThrow(/not a valid image\/png/);
    });

    it('refuses an empty file and one over 256 KB', async () => {
      await expect(
        service.setIcon('a', Buffer.alloc(0), 'image/png', by),
      ).rejects.toThrow(/empty/);
      const big = Buffer.concat([PNG, Buffer.alloc(256 * 1024)]);
      await expect(service.setIcon('a', big, 'image/png', by)).rejects.toThrow(
        /at most 256 KB/,
      );
    });

    it('refuses an SVG with a script, an event handler or a javascript link', async () => {
      for (const body of [
        '<svg><script>alert(1)</script></svg>',
        '<svg onload="alert(1)"></svg>',
        '<svg><a href="javascript:alert(1)"/></svg>',
      ]) {
        await expect(
          service.setIcon('a', Buffer.from(body), 'image/svg+xml', by),
        ).rejects.toThrow(/cannot contain scripts/);
      }
      expect(manager.update).not.toHaveBeenCalled();
    });

    it('says when the verdict does not exist', async () => {
      await expect(
        service.setIcon('zzz', PNG, 'image/png', by),
      ).rejects.toThrow(NotFoundException);
    });

    it('removes an icon and records it, or does nothing when there is none', async () => {
      stored[0] = verdict('a', 1, {
        iconUpdatedAt: new Date(),
        iconMimeType: 'image/png',
      });
      await service.removeIcon('a', by);
      expect(manager.update.mock.calls[0][2]).toEqual({
        iconData: null,
        iconMimeType: null,
        iconUpdatedAt: null,
      });
      expect(audit.record.mock.calls[0][0].action).toBe('verdict.icon_removed');

      manager.update.mockClear();
      audit.record.mockClear();
      await service.removeIcon('b', by);
      expect(manager.update).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('gives the view an address that changes with the icon, or none', async () => {
      const at = new Date('2026-10-13T10:00:00Z');
      stored[0] = verdict('a', 1, { iconUpdatedAt: at });
      const [first, second] = await service.list();
      expect(first.iconUrl).toBe(`/verdicts/a/icon?v=${at.getTime()}`);
      expect(second.iconUrl).toBeNull();
    });
  });

  describe('reorder', () => {
    it('renumbers in the requested order and records the order', async () => {
      await service.reorder(['b', 'a'], by);

      expect(manager.update).toHaveBeenCalledWith(
        Verdict,
        { id: 'b' },
        { position: 1 },
      );
      expect(manager.update).toHaveBeenCalledWith(
        Verdict,
        { id: 'a' },
        { position: 2 },
      );
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        action: 'verdict.reordered',
        changes: { order: ['b', 'a'] },
      });
    });

    it('records nothing when the order is unchanged', async () => {
      await service.reorder(['a', 'b'], by);
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('refuses an order that is not every verdict once', async () => {
      await expect(service.reorder(['a'], by)).rejects.toThrow(
        BadRequestException,
      );
      expect(manager.update).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('removes the verdict and its texts, closes the gap and records what it was', async () => {
      await expect(service.remove('a', by)).resolves.toBe(true);

      expect(translations.removeAll).toHaveBeenCalledWith(
        'verdict',
        'a',
        manager,
      );
      expect(manager.delete).toHaveBeenCalledWith(Verdict, { id: 'a' });
      expect(manager.query).toHaveBeenCalledTimes(1);
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        action: 'verdict.deleted',
        changes: { name: 'True', colour: '#2e7d32' },
      });
    });

    it('is refused while a saved filter uses the verdict, and names the filters', async () => {
      savedFilters.namesUsing.mockResolvedValue([
        'Misleading claims',
        'Weekly check',
      ]);
      await expect(service.remove('a', by)).rejects.toThrow(
        'Saved filters use this verdict (Misleading claims, Weekly check). Delete them first',
      );
      expect(savedFilters.namesUsing).toHaveBeenCalledWith('verdict', 'a');
      expect(manager.delete).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('says when the verdict does not exist', async () => {
      await expect(service.remove('zzz', by)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('says so when stories use the verdict (the database refuses the delete)', async () => {
      manager.delete.mockRejectedValue({ driverError: { code: '23001' } });
      await expect(service.remove('a', by)).rejects.toThrow(
        /Stories use this verdict/,
      );
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('passes on other database errors', async () => {
      manager.delete.mockRejectedValue(new Error('disk full'));
      await expect(service.remove('a', by)).rejects.toThrow('disk full');
    });
  });
});
