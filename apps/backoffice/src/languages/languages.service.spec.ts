import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Caller } from '../common/caller';
import { Language } from '../database/entities/language.entity';
import { LanguagesService } from './languages.service';

const language = (overrides: Partial<Language>): Language =>
  ({
    name: overrides.code,
    baseLanguageId: null,
    isBuiltIn: false,
    isDefault: false,
    ...overrides,
  }) as Language;

const EN = language({
  id: 'en-id',
  code: 'en',
  name: 'English',
  isBuiltIn: true,
  isDefault: true,
});
const FR = language({
  id: 'fr-id',
  code: 'fr',
  name: 'Français',
  baseLanguageId: 'en-id',
  isBuiltIn: true,
});
const PT = language({
  id: 'pt-id',
  code: 'pt-cv',
  name: 'Kabuverdianu',
  baseLanguageId: 'fr-id',
});
const KEA = language({
  id: 'kea-id',
  code: 'kea',
  name: 'Kriolu',
  baseLanguageId: 'pt-id',
});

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

describe('LanguagesService', () => {
  let all: Language[];
  let manager: {
    create: jest.Mock;
    save: jest.Mock;
    update: jest.Mock;
    delete: jest.Mock;
  };
  let repo: { find: jest.Mock; findOne: jest.Mock; manager: object };
  let audit: { record: jest.Mock };
  let service: LanguagesService;

  beforeEach(() => {
    all = [EN, FR, PT, KEA];
    manager = {
      create: jest.fn((_entity: unknown, data: object) => data),
      save: jest.fn((data: object) => {
        const saved = { id: 'new-id', ...data };
        all.push(saved as never);
        return Promise.resolve(saved);
      }),
      update: jest.fn(),
      delete: jest.fn(),
    };
    repo = {
      find: jest.fn(() => Promise.resolve(all)),
      findOne: jest.fn(({ where }: { where: { id?: string; code?: string } }) =>
        Promise.resolve(
          all.find((l) => l.id === where.id || l.code === where.code) ?? null,
        ),
      ),
      manager: {
        transaction: jest.fn((work: (m: object) => unknown) => work(manager)),
      },
    };
    audit = { record: jest.fn() };
    service = new LanguagesService(repo as never, audit as never);
  });

  describe('chainFor', () => {
    it('follows the base languages up to English', async () => {
      const chain = await service.chainFor('kea');
      expect(chain.map((l) => l.code)).toEqual(['kea', 'pt-cv', 'fr', 'en']);
    });

    it('ignores case and surrounding spaces in the code', async () => {
      expect((await service.chainFor(' FR ')).map((l) => l.code)).toEqual([
        'fr',
        'en',
      ]);
    });

    it('gives English alone for no code or an unknown one', async () => {
      expect((await service.chainFor(undefined)).map((l) => l.code)).toEqual([
        'en',
      ]);
      expect((await service.chainFor('xx')).map((l) => l.code)).toEqual(['en']);
    });

    it('stops at a loop in the data instead of going round forever', async () => {
      all = [
        EN,
        { ...PT, baseLanguageId: 'kea-id' } as Language,
        { ...KEA, baseLanguageId: 'pt-id' } as Language,
      ];
      const chain = await service.chainFor('kea');
      expect(chain.map((l) => l.code)).toEqual(['kea', 'pt-cv']);
    });
  });

  describe('create', () => {
    it('lower-cases the code, trims the name and records the creation', async () => {
      all = [EN, FR];
      await service.create(
        { code: ' PT-CV ', name: ' Kabuverdianu ', baseLanguageId: 'fr-id' },
        by,
      );

      expect(manager.create).toHaveBeenCalledWith(Language, {
        code: 'pt-cv',
        name: 'Kabuverdianu',
        baseLanguageId: 'fr-id',
        isBuiltIn: false,
      });
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        action: 'language.created',
        changes: { code: 'pt-cv', name: 'Kabuverdianu', base: 'fr' },
      });
      expect(audit.record.mock.calls[0][1]).toBe(manager);
    });

    it.each(['x', 'pt_cv', 'p', 'portuguese1', 'pt-', 'pt cv'])(
      'refuses the code %p',
      async (code) => {
        await expect(
          service.create({ code, name: 'Name', baseLanguageId: 'en-id' }, by),
        ).rejects.toThrow(BadRequestException);
      },
    );

    it('refuses a name that is empty or too long', async () => {
      await expect(
        service.create({ code: 'de', name: '  ', baseLanguageId: 'en-id' }, by),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.create(
          { code: 'de', name: 'x'.repeat(101), baseLanguageId: 'en-id' },
          by,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('refuses a code that exists and a base language that does not', async () => {
      await expect(
        service.create(
          { code: 'FR', name: 'Again', baseLanguageId: 'en-id' },
          by,
        ),
      ).rejects.toThrow(ConflictException);
      await expect(
        service.create(
          { code: 'de', name: 'Deutsch', baseLanguageId: 'nope' },
          by,
        ),
      ).rejects.toThrow(NotFoundException);
      expect(audit.record).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('refuses to change a built-in language', async () => {
      await expect(service.update('fr-id', { name: 'x' }, by)).rejects.toThrow(
        /delivered with the system/,
      );
    });

    it('changes the name and base language and records old and new values', async () => {
      await service.update(
        'pt-id',
        { name: 'Cape Verdean', baseLanguageId: 'en-id' },
        by,
      );

      expect(manager.update).toHaveBeenCalledWith(
        Language,
        { id: 'pt-id' },
        { name: 'Cape Verdean', baseLanguageId: 'en-id' },
      );
      expect(audit.record.mock.calls[0][0].changes).toEqual({
        name: ['Kabuverdianu', 'Cape Verdean'],
        base: ['fr', 'en'],
      });
    });

    it('does nothing and records nothing when nothing differs', async () => {
      await service.update(
        'pt-id',
        { name: 'Kabuverdianu', baseLanguageId: 'fr-id' },
        by,
      );
      expect(manager.update).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('refuses a base language that depends on the language, or the language itself', async () => {
      await expect(
        service.update('pt-id', { baseLanguageId: 'kea-id' }, by),
      ).rejects.toThrow(/already depends on/);
      await expect(
        service.update('pt-id', { baseLanguageId: 'pt-id' }, by),
      ).rejects.toThrow(/already depends on/);
      expect(manager.update).not.toHaveBeenCalled();
    });
  });

  describe('setDefault', () => {
    it('makes another language the default, taking it from the old one in one transaction', async () => {
      const result = await service.setDefault('fr-id', by);
      expect(manager.update.mock.calls).toEqual([
        [Language, { isDefault: true }, { isDefault: false }],
        [Language, { id: 'fr-id' }, { isDefault: true }],
      ]);
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        action: 'language.default_set',
        changes: { default: ['en', 'fr'] },
      });
      expect(result).toBeDefined();
    });

    it('does nothing for the language that already is the default', async () => {
      await service.setDefault('en-id', by);
      expect(manager.update).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('refuses a built-in language', async () => {
      await expect(service.remove('en-id', by)).rejects.toThrow(
        /delivered with the system/,
      );
    });

    it('refuses the default language and says to choose another first', async () => {
      all = all.map((item) =>
        item.id === 'kea-id'
          ? ({ ...item, isDefault: true } as Language)
          : item,
      );
      await expect(service.remove('kea-id', by)).rejects.toThrow(
        /default language/,
      );
      expect(manager.delete).not.toHaveBeenCalled();
    });

    it('refuses a language that is the base of another and names it', async () => {
      await expect(service.remove('pt-id', by)).rejects.toThrow(/Kriolu/);
      expect(manager.delete).not.toHaveBeenCalled();
    });

    it('deletes a language nothing depends on and records it', async () => {
      await expect(service.remove('kea-id', by)).resolves.toBe(true);
      expect(manager.delete).toHaveBeenCalledWith(Language, { id: 'kea-id' });
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        action: 'language.deleted',
        changes: { code: 'kea', name: 'Kriolu' },
      });
    });
  });
});
