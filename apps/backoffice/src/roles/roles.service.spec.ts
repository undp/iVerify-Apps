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

    await service.seedDefaultRoles();

    expect(save).toHaveBeenCalledTimes(1);
    expect(
      save.mock.calls[0][0].map((role: { name: string }) => role.name),
    ).toEqual(DEFAULT_ROLES.map((role) => role.name));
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
