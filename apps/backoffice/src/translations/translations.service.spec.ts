import { BadRequestException, ConflictException } from '@nestjs/common';
import { Language, Translation } from '@iverify/backoffice-db';
import { diffTexts, TranslationsService } from './translations.service';

const lang = (id: string, code: string, baseLanguageId: string | null) =>
  ({ id, code, baseLanguageId }) as Language;
const EN = lang('en-id', 'en', null);
const FR = lang('fr-id', 'fr', 'en-id');
const PT = lang('pt-id', 'pt-cv', 'fr-id');

const row = (
  languageId: string,
  entityId: string,
  field: string,
  value: string,
) => ({ languageId, entityId, field, value }) as Translation;

describe('diffTexts', () => {
  const before = {
    en: { name: 'True', description: 'Accurate' },
    fr: { name: 'Vrai' },
  };

  it('keeps only what differs, with old and new text', () => {
    const result = diffTexts(before, [
      { languageCode: 'en', fields: { name: 'True', description: 'Correct' } },
      { languageCode: 'fr', fields: { name: 'Vrai', description: 'Exact' } },
    ]);
    expect(result.changes).toEqual([
      { languageCode: 'en', fields: { description: 'Correct' } },
      { languageCode: 'fr', fields: { description: 'Exact' } },
    ]);
    expect(result.diff).toEqual({
      en: { description: ['Accurate', 'Correct'] },
      fr: { description: [null, 'Exact'] },
    });
  });

  it('treats null as removing the text and a missing field as no change', () => {
    const result = diffTexts(before, [
      { languageCode: 'FR', fields: { name: null, description: undefined } },
    ]);
    expect(result.changes).toEqual([
      { languageCode: 'fr', fields: { name: '' } },
    ]);
    expect(result.diff).toEqual({ fr: { name: ['Vrai', null] } });
  });

  it('ignores surrounding spaces and removing a text that was never written', () => {
    const result = diffTexts(before, [
      { languageCode: 'en', fields: { name: '  True ' } },
      { languageCode: 'es', fields: { name: '' } },
    ]);
    expect(result.changes).toEqual([]);
    expect(result.diff).toEqual({});
  });
});

describe('TranslationsService', () => {
  let rows: Translation[];
  let repo: { find: jest.Mock };
  let languages: { chainFor: jest.Mock; findAll: jest.Mock };
  let service: TranslationsService;

  beforeEach(() => {
    rows = [];
    repo = { find: jest.fn(() => Promise.resolve(rows)) };
    languages = {
      chainFor: jest.fn().mockResolvedValue([PT, FR, EN]),
      findAll: jest.fn().mockResolvedValue([EN, FR, PT]),
    };
    service = new TranslationsService(repo as never, languages as never);
  });

  describe('resolve', () => {
    it('uses the nearest language in the chain for each field', async () => {
      rows = [
        row('en-id', 'v1', 'name', 'True'),
        row('en-id', 'v1', 'description', 'Accurate'),
        row('fr-id', 'v1', 'name', 'Vrai'),
        row('pt-id', 'v1', 'description', 'Verdadi desc'),
      ];
      const result = await service.resolve('verdict', ['v1', 'v2'], 'pt-cv');
      expect(result.get('v1')).toEqual({
        name: 'Vrai',
        description: 'Verdadi desc',
      });
      expect(result.get('v2')).toEqual({});
    });

    it('does not query when there are no records', async () => {
      await service.resolve('verdict', [], 'fr');
      expect(repo.find).not.toHaveBeenCalled();
    });
  });

  describe('forAdmin', () => {
    it('gives each language its own text or the inherited one, flagged', async () => {
      rows = [
        row('en-id', 'v1', 'name', 'True'),
        row('fr-id', 'v1', 'name', 'Vrai'),
      ];
      const result = await service.forAdmin(
        'verdict',
        ['v1'],
        ['name', 'description'],
      );
      expect(result.get('v1')).toEqual([
        {
          languageCode: 'en',
          texts: { name: 'True', description: '' },
          inherited: { name: false, description: true },
        },
        {
          languageCode: 'fr',
          texts: { name: 'Vrai', description: '' },
          inherited: { name: false, description: true },
        },
        {
          languageCode: 'pt-cv',
          texts: { name: 'Vrai', description: '' },
          inherited: { name: true, description: true },
        },
      ]);
    });
  });

  describe('apply', () => {
    let execute: jest.Mock;
    let values: jest.Mock;
    let orUpdate: jest.Mock;
    let manager: {
      createQueryBuilder: jest.Mock;
      delete: jest.Mock;
      find: jest.Mock;
    };
    const options = { requiredInEnglish: ['name'], maxLength: { name: 10 } };
    // What the check for an English text another record already has sees: how many such records there are
    let others: number;
    let wheres: unknown[][];
    const builder: Record<string, unknown> = {};

    beforeEach(() => {
      others = 0;
      wheres = [];
      Object.assign(builder, {
        where: () => builder,
        andWhere: (...args: unknown[]) => {
          wheres.push(args);
          return builder;
        },
        getCount: () => Promise.resolve(others),
      });
      execute = jest.fn();
      orUpdate = jest.fn(() => ({ execute }));
      values = jest.fn(() => ({ orUpdate }));
      manager = {
        createQueryBuilder: jest.fn(() => ({
          insert: () => ({ into: () => ({ values }) }),
          where: () => builder,
          andWhere: (...args: unknown[]) => {
            wheres.push(args);
            return builder;
          },
          getCount: () => Promise.resolve(others),
        })),
        delete: jest.fn(),
        find: jest.fn().mockResolvedValue([row('en-id', 'v1', 'name', 'True')]),
      };
    });

    it('upserts written texts and deletes emptied ones', async () => {
      await service.apply(
        'verdict',
        'v1',
        [
          { languageCode: 'en', fields: { name: ' True ' } },
          { languageCode: 'FR', fields: { name: 'Vrai', description: '' } },
        ],
        options,
        manager as never,
      );

      const saved = values.mock.calls[0][0];
      expect(saved).toEqual([
        expect.objectContaining({
          languageId: 'en-id',
          field: 'name',
          value: 'True',
        }),
        expect.objectContaining({
          languageId: 'fr-id',
          field: 'name',
          value: 'Vrai',
        }),
      ]);
      expect(manager.delete).toHaveBeenCalledWith(Translation, {
        entityType: 'verdict',
        entityId: 'v1',
        languageId: 'fr-id',
        field: 'description',
      });
    });

    describe('a text that has to be unique', () => {
      const unique = {
        field: 'name',
        message: (text: string) => `${text} is taken`,
      };

      it('refuses an English text another record already has', async () => {
        others = 1;
        await expect(
          service.apply(
            'verdict',
            'v1',
            [{ languageCode: 'en', fields: { name: 'True' } }],
            { ...options, unique },
            manager as never,
          ),
        ).rejects.toThrow(new ConflictException('True is taken'));
      });

      it('looks only at the other records, in English, and ignores the case', async () => {
        await service.apply(
          'verdict',
          'v1',
          [{ languageCode: 'en', fields: { name: 'True' } }],
          { ...options, unique },
          manager as never,
        );
        const asked = wheres.map(([sql]) => String(sql));
        expect(asked).toContain('text.entityId <> :entityId');
        expect(asked).toContain('text.languageId = :languageId');
        expect(asked).toContain('LOWER(text.value) = LOWER(:value)');
      });

      it('narrows the other records to the ones given', async () => {
        await service.apply(
          'criterion',
          'c1',
          [{ languageCode: 'en', fields: { name: 'True' } }],
          { ...options, unique: { ...unique, among: ['c1', 'c2'] } },
          manager as never,
        );
        expect(wheres.map(([sql]) => String(sql))).toContain(
          'text.entityId IN (:...among)',
        );
      });

      it('does not ask when the English text is not in the change', async () => {
        others = 1;
        await service.apply(
          'verdict',
          'v1',
          [{ languageCode: 'fr', fields: { name: 'Vrai' } }],
          { ...options, unique },
          manager as never,
        );
        expect(wheres).toHaveLength(0);
      });
    });

    it('refuses a language the system does not have', async () => {
      await expect(
        service.apply(
          'verdict',
          'v1',
          [{ languageCode: 'de', fields: { name: 'x' } }],
          options,
          manager as never,
        ),
      ).rejects.toThrow(/not a language of the system/);
    });

    it('refuses the same language twice', async () => {
      await expect(
        service.apply(
          'verdict',
          'v1',
          [
            { languageCode: 'en', fields: { name: 'a' } },
            { languageCode: 'EN', fields: { name: 'b' } },
          ],
          options,
          manager as never,
        ),
      ).rejects.toThrow(/more than once/);
    });

    it('refuses a text over the limit', async () => {
      await expect(
        service.apply(
          'verdict',
          'v1',
          [{ languageCode: 'en', fields: { name: 'x'.repeat(11) } }],
          options,
          manager as never,
        ),
      ).rejects.toThrow(/at most 10 characters/);
    });

    it('refuses when the English text a record needs is missing afterwards', async () => {
      manager.find.mockResolvedValue([]);
      await expect(
        service.apply(
          'verdict',
          'v1',
          [{ languageCode: 'fr', fields: { name: 'Vrai' } }],
          options,
          manager as never,
        ),
      ).rejects.toThrow(
        new BadRequestException('The English name is required'),
      );
    });
  });
});
