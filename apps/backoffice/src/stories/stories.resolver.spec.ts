import { User } from '@iverify/backoffice-db';
import { AuthUser } from '../common/auth-user';
import { TranslationsService } from '../translations/translations.service';
import { StoriesResolver } from './stories.resolver';
import { StoriesService } from './stories.service';

const person = (
  id: string,
  name: string,
  role: { id: string; name: string },
  avatarUpdatedAt: Date | null = null,
) => ({ id, name, role, avatarUpdatedAt }) as unknown as User;

const viewer = (language?: string | null): AuthUser => ({
  id: 'v',
  email: 'v@example.org',
  name: 'Viewer',
  roleId: 'r-sup',
  roleName: 'Supervisor',
  permissions: ['story.assign'],
  language,
  mustChangePassword: false,
});

describe('StoriesResolver.assignableUsers', () => {
  const editor = { id: 'r-ed', name: 'Editor' };
  const checker = { id: 'r-fc', name: 'Fact-Checker' };
  const users = [
    person('a', 'Ada', editor, new Date(1700000000000)),
    person('b', 'Ben', checker),
    person('c', 'Cleo', editor),
  ];
  let translations: { resolve: jest.Mock };
  let resolver: StoriesResolver;

  beforeEach(() => {
    translations = { resolve: jest.fn() };
    resolver = new StoriesResolver(
      {
        assignableUsers: jest.fn().mockResolvedValue(users),
      } as unknown as StoriesService,
      translations as unknown as TranslationsService,
    );
  });

  it("gives each role in the asking person's language, and asks once for each role", async () => {
    translations.resolve.mockResolvedValue(
      new Map([
        ['r-ed', { name: 'Éditeur' }],
        ['r-fc', { name: 'Vérificateur' }],
      ]),
    );
    const result = await resolver.assignableUsers(viewer('fr'));
    expect(result.map((u) => u.roleName)).toEqual([
      'Éditeur',
      'Vérificateur',
      'Éditeur',
    ]);
    expect(translations.resolve).toHaveBeenCalledTimes(1);
    expect(translations.resolve).toHaveBeenCalledWith(
      'role',
      ['r-ed', 'r-fc'],
      'fr',
    );
  });

  it("keeps the role's own name where a language has no translation of it", async () => {
    translations.resolve.mockResolvedValue(
      new Map([
        ['r-ed', { name: 'Éditeur' }],
        ['r-fc', {}],
      ]),
    );
    const result = await resolver.assignableUsers(viewer('fr'));
    expect(result.map((u) => u.roleName)).toEqual([
      'Éditeur',
      'Fact-Checker',
      'Éditeur',
    ]);
  });

  it('uses the default language for a person who has not chosen one', async () => {
    translations.resolve.mockResolvedValue(new Map());
    const result = await resolver.assignableUsers(viewer(null));
    expect(translations.resolve).toHaveBeenCalledWith(
      'role',
      expect.any(Array),
      undefined,
    );
    expect(result.map((u) => u.roleName)).toEqual([
      'Editor',
      'Fact-Checker',
      'Editor',
    ]);
  });

  it('gives where each picture is read, or null for a person with none', async () => {
    translations.resolve.mockResolvedValue(new Map());
    const result = await resolver.assignableUsers(viewer());
    expect(result.map((u) => u.avatarUrl)).toEqual([
      '/users/a/avatar?v=1700000000000',
      null,
      null,
    ]);
  });
});
