import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Caller } from '../common/caller';
import { Criterion } from '@iverify/backoffice-db';
import { CriteriaService } from './criteria.service';

const item = (
  id: string,
  position: number,
  kind: 'intake' | 'review' | 'final' = 'intake',
  over: Partial<Criterion> = {},
) => ({ id, position, kind, required: true, flag: null, ...over }) as Criterion;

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

describe('CriteriaService', () => {
  let stored: Criterion[];
  let manager: {
    maximum: jest.Mock;
    find: jest.Mock;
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
  let service: CriteriaService;

  beforeEach(() => {
    stored = [item('a', 1), item('b', 2)];
    manager = {
      maximum: jest.fn().mockResolvedValue(2),
      find: jest.fn().mockResolvedValue([{ id: 'a' }, { id: 'b' }]),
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
        Promise.resolve(stored.find((c) => c.id === where.id) ?? null),
      ),
      manager: {
        transaction: jest.fn((work: (m: object) => unknown) => work(manager)),
      },
    };
    translations = {
      resolve: jest.fn(() =>
        Promise.resolve({ get: () => ({ text: 'Is it public?' }) }),
      ),
      forAdmin: jest.fn(() => Promise.resolve(new Map())),
      ownTexts: jest.fn().mockResolvedValue({ en: { text: 'Is it public?' } }),
      apply: jest.fn(),
      removeAll: jest.fn(),
    };
    audit = { record: jest.fn() };
    service = new CriteriaService(
      repo as never,
      translations as never,
      audit as never,
    );
  });

  it('lists one checklist only, in order', async () => {
    await service.list('review');
    expect(repo.find).toHaveBeenCalledWith({
      where: { kind: 'review' },
      order: { position: 'ASC' },
    });
  });

  describe('create', () => {
    it('can add an optional item that flags the story, and records it', async () => {
      await service.create(
        'intake',
        [{ languageCode: 'en', text: 'Is a minor involved?' }],
        by,
        { required: false, flag: 'sensitive' },
      );
      expect(manager.create).toHaveBeenCalledWith(Criterion, {
        kind: 'intake',
        position: 3,
        required: false,
        flag: 'sensitive',
      });
      expect(audit.record.mock.calls[0][0].changes).toMatchObject({
        required: false,
        flag: 'sensitive',
      });
    });

    it('refuses an optional or flagged item for the review and final checklists, and a flag on a required one', async () => {
      const text = [{ languageCode: 'en', text: 'x' }];
      await expect(
        service.create('review', text, by, { required: false }),
      ).rejects.toThrow(/Only the items of the intake checklist/);
      await expect(
        service.create('final', text, by, {
          required: false,
          flag: 'sensitive',
        }),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.create('intake', text, by, { flag: 'sensitive' }),
      ).rejects.toThrow(/make it optional first/);
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('adds the item at the end of its own checklist and records it', async () => {
      await service.create(
        'intake',
        [{ languageCode: 'en', text: 'Is a minor involved?' }],
        by,
      );

      expect(manager.maximum).toHaveBeenCalledWith(Criterion, 'position', {
        kind: 'intake',
      });
      expect(manager.create).toHaveBeenCalledWith(Criterion, {
        kind: 'intake',
        position: 3,
        required: true,
        flag: null,
      });
      expect(translations.apply.mock.calls[0][4]).toBe(manager);
      // a new text has to differ from the others of its own checklist
      expect(manager.find).toHaveBeenCalledWith(Criterion, {
        where: { kind: 'intake' },
        select: { id: true },
      });
      expect(translations.apply.mock.calls[0][3]).toEqual({
        requiredInEnglish: ['text'],
        maxLength: { text: 300 },
        unique: {
          field: 'text',
          among: ['a', 'b'],
          message: expect.any(Function),
        },
      });
      expect(
        translations.apply.mock.calls[0][3].unique.message('Is it ok?'),
      ).toBe('This criterion already exists in the checklist: "Is it ok?"');
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        action: 'criterion.created',
        changes: {
          kind: 'intake',
          texts: { en: { text: [null, 'Is a minor involved?'] } },
        },
      });
    });

    it('passes on the refusal when the English text is missing, recording nothing', async () => {
      translations.apply.mockRejectedValue(
        new BadRequestException('The English text is required'),
      );
      await expect(
        service.create(
          'review',
          [{ languageCode: 'fr', text: 'Sans anglais' }],
          by,
        ),
      ).rejects.toThrow(/English text is required/);
      expect(audit.record).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('saves only the changed texts and records them', async () => {
      await service.update(
        'a',
        [
          { languageCode: 'en', text: 'Is it public?' },
          { languageCode: 'es', text: '¿Es público?' },
        ],
        by,
      );
      expect(translations.apply.mock.calls[0][2]).toEqual([
        { languageCode: 'es', fields: { text: '¿Es público?' } },
      ]);
      expect(translations.apply.mock.calls[0][3].unique.among).toEqual([
        'a',
        'b',
      ]);
      expect(audit.record.mock.calls[0][0].changes).toEqual({
        kind: 'intake',
        texts: { es: { text: [null, '¿Es público?'] } },
      });
    });

    it('does nothing when the texts are the same', async () => {
      await service.update(
        'a',
        [{ languageCode: 'en', text: 'Is it public?' }],
        by,
      );
      expect(repo.manager['transaction']).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('says when the item does not exist', async () => {
      await expect(service.update('zzz', [], by)).rejects.toThrow(
        NotFoundException,
      );
    });

    describe('optional items and their flags', () => {
      const same = [{ languageCode: 'en', text: 'Is it public?' }];

      it('makes an intake item optional with a flag, without touching its texts, and records both', async () => {
        await service.update('a', same, by, {
          required: false,
          flag: 'sensitive',
        });
        expect(manager.update).toHaveBeenCalledWith(
          Criterion,
          { id: 'a' },
          { required: false, flag: 'sensitive' },
        );
        expect(translations.apply.mock.calls[0][2]).toEqual([]);
        expect(audit.record.mock.calls[0][0].changes).toEqual({
          kind: 'intake',
          texts: {},
          required: [true, false],
          flag: [null, 'sensitive'],
        });
      });

      it('changes only the flag of an optional item', async () => {
        stored = [
          item('a', 1, 'intake', { required: false, flag: 'sensitive' }),
        ];
        await service.update('a', same, by, { flag: 'manipulation' });
        expect(manager.update).toHaveBeenCalledWith(
          Criterion,
          { id: 'a' },
          { required: false, flag: 'manipulation' },
        );
        expect(audit.record.mock.calls[0][0].changes).toEqual({
          kind: 'intake',
          texts: {},
          flag: ['sensitive', 'manipulation'],
        });
      });

      it('takes the flag off when the item is made required again', async () => {
        stored = [
          item('a', 1, 'intake', { required: false, flag: 'sensitive' }),
        ];
        await service.update('a', same, by, { required: true });
        expect(manager.update).toHaveBeenCalledWith(
          Criterion,
          { id: 'a' },
          { required: true, flag: null },
        );
      });

      it('does nothing when the options are those it has', async () => {
        stored = [
          item('a', 1, 'intake', { required: false, flag: 'sensitive' }),
        ];
        await service.update('a', same, by, {
          required: false,
          flag: 'sensitive',
        });
        expect(repo.manager['transaction']).not.toHaveBeenCalled();
      });

      it('refuses a flag on an item that has to be ticked, and a flag that does not exist', async () => {
        await expect(
          service.update('a', same, by, { flag: 'sensitive' }),
        ).rejects.toThrow(/make it optional first/);
        await expect(
          service.update('a', same, by, { required: false, flag: 'secret' }),
        ).rejects.toThrow(/not a flag a story can have/);
        expect(manager.update).not.toHaveBeenCalled();
      });

      it('refuses to make an item of the review or final checklist optional or flagged', async () => {
        for (const kind of ['review', 'final'] as const) {
          stored = [item('a', 1, kind)];
          await expect(
            service.update('a', same, by, { required: false }),
          ).rejects.toThrow(BadRequestException);
          await expect(
            service.update('a', same, by, {
              required: false,
              flag: 'sensitive',
            }),
          ).rejects.toThrow(/Only the items of the intake checklist/);
        }
        expect(manager.update).not.toHaveBeenCalled();
      });
    });
  });

  describe('reorder', () => {
    it('renumbers one checklist and records its order', async () => {
      await service.reorder('intake', ['b', 'a'], by);
      expect(manager.update).toHaveBeenCalledWith(
        Criterion,
        { id: 'b' },
        { position: 1 },
      );
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        action: 'criterion.reordered',
        entityId: 'list:intake',
        changes: { kind: 'intake', order: ['b', 'a'] },
      });
    });

    it('refuses ids that are not the whole checklist', async () => {
      await expect(
        service.reorder('intake', ['a', 'other-list'], by),
      ).rejects.toThrow(BadRequestException);
    });

    it('records nothing when the order is unchanged', async () => {
      await service.reorder('intake', ['a', 'b'], by);
      expect(audit.record).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('removes the item and its texts, renumbers its checklist and records what it was', async () => {
      await expect(service.remove('a', by)).resolves.toBe(true);

      expect(translations.removeAll).toHaveBeenCalledWith(
        'criterion',
        'a',
        manager,
      );
      expect(manager.delete).toHaveBeenCalledWith(Criterion, { id: 'a' });
      expect(manager.query.mock.calls[0][1]).toEqual(['intake']);
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        action: 'criterion.deleted',
        changes: { kind: 'intake', text: 'Is it public?' },
      });
    });

    it('says when the item does not exist', async () => {
      await expect(service.remove('zzz', by)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
