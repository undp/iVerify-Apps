import { DEFAULT_ROLES } from './default-roles';
import { RolesService } from './roles.service';

describe('RolesService.seedDefaultRoles', () => {
  const query = jest.fn();
  const count = jest.fn();
  const save = jest.fn();
  const create = jest.fn((role: unknown) => role);
  const manager = {
    query,
    getRepository: () => ({ count, save, create }),
  };
  const repository = {
    manager: {
      transaction: (work: (m: typeof manager) => unknown) => work(manager),
    },
  };
  const service = new RolesService(repository as never);

  beforeEach(() => jest.clearAllMocks());

  it('creates every default role on a fresh install', async () => {
    count.mockResolvedValue(0);
    save.mockImplementation((roles: { key: string }[]) =>
      Promise.resolve(roles.map((role) => ({ ...role, id: `id-${role.key}` }))),
    );
    query.mockResolvedValue([]);

    await service.seedDefaultRoles();

    expect(save).toHaveBeenCalledTimes(1);
    expect(
      save.mock.calls[0][0].map((role: { name: string }) => role.name),
    ).toEqual(DEFAULT_ROLES.map((role) => role.name));
    // the texts are not columns of the role
    expect(save.mock.calls[0][0][0]).not.toHaveProperty('texts');
  });

  it('gives each default role its name and description in the delivered languages', async () => {
    count.mockResolvedValue(0);
    save.mockImplementation((roles: { key: string }[]) =>
      Promise.resolve(roles.map((role) => ({ ...role, id: `id-${role.key}` }))),
    );
    query.mockImplementation((sql: string) =>
      Promise.resolve(
        sql.includes('FROM "languages"')
          ? [
              { id: 'l-en', code: 'en' },
              { id: 'l-fr', code: 'fr' },
              { id: 'l-es', code: 'es' },
            ]
          : [],
      ),
    );

    await service.seedDefaultRoles();

    const inserted = query.mock.calls
      .filter(([sql]) => String(sql).includes('INSERT INTO "translations"'))
      .map(([, params]) => params as string[]);
    // seven roles, three languages, two fields
    expect(inserted).toHaveLength(42);
    expect(inserted).toContainEqual([
      'l-fr',
      'id-SUPERVISOR',
      'name',
      'Superviseur',
    ]);
    expect(inserted).toContainEqual([
      'l-es',
      'id-FACT_CHECKER',
      'name',
      'Verificador',
    ]);
    expect(inserted).toContainEqual(['l-en', 'id-EDITOR', 'name', 'Editor']);
    expect(inserted).toContainEqual([
      'l-fr',
      'id-SENIOR_SUPERVISOR',
      'name',
      'Superviseur senior',
    ]);
    expect(inserted).toContainEqual([
      'l-es',
      'id-SENIOR_FACT_CHECKER',
      'name',
      'Verificador sénior',
    ]);
    expect(inserted).toContainEqual([
      'l-fr',
      'id-SENIOR_EDITOR',
      'name',
      'Éditeur senior',
    ]);
  });

  it('does nothing once roles exist, so renamed or removed defaults stay that way', async () => {
    count.mockResolvedValue(1);

    await service.seedDefaultRoles();

    expect(save).not.toHaveBeenCalled();
  });

  it('takes the database lock before it looks, so two instances cannot both seed', async () => {
    count.mockResolvedValue(1);

    await service.seedDefaultRoles();

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('pg_advisory_xact_lock'),
    );
    expect(query.mock.invocationCallOrder[0]).toBeLessThan(
      count.mock.invocationCallOrder[0],
    );
  });
});
