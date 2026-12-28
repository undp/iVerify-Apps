import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { MeedanConnectionInput } from './migration-check.types';

const valid = {
  workspace: 'iverify-honduras-cheki',
  apiKey: 'AbC123-key_value',
  startDate: '2025-01-01T00:00:00.000Z',
  language: 'es-hn',
};

const problems = async (changes: Record<string, unknown> = {}) =>
  (
    await validate(
      plainToInstance(MeedanConnectionInput, { ...valid, ...changes }),
    )
  ).flatMap((error) => Object.values(error.constraints ?? {}));

describe('MeedanConnectionInput', () => {
  it('accepts a right connection', async () => {
    expect(await problems()).toEqual([]);
  });

  it.each(['has space', 'new\nline', 'tab\tkey', 'clé', ''])(
    'refuses a key with characters a key does not have: %j',
    async (apiKey) => {
      expect((await problems({ apiKey })).length).toBeGreaterThan(0);
    },
  );

  it('does not repeat the key in what it says', async () => {
    const said = (await problems({ apiKey: 'bad key\nSECRET' })).join(' ');
    expect(said).not.toContain('SECRET');
  });

  it.each(['pt-br', 'es-co', 'hy', 'en-mw'])(
    'accepts the language code %s',
    async (language) => {
      expect(await problems({ language })).toEqual([]);
    },
  );

  it.each(['english', '', 'es_hn', 'a'])(
    'refuses %j as a language code',
    async (language) => {
      expect((await problems({ language })).length).toBeGreaterThan(0);
    },
  );

  it.each(['a b', 'x") { y } #', '-start', ''])(
    'refuses the workspace %j',
    async (workspace) => {
      expect((await problems({ workspace })).length).toBeGreaterThan(0);
    },
  );
});
