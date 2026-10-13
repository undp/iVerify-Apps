import { BootstrapService } from './bootstrap.service';

describe('BootstrapService', () => {
  const seedDefaultRoles = jest.fn();
  const findFirstWithPermission = jest.fn();
  const count = jest.fn();
  const create = jest.fn();
  const hash = jest.fn().mockResolvedValue('hashed-password');
  let bootstrapAdmin: { email?: string; password?: string };

  const buildService = () =>
    new BootstrapService(
      { seedDefaultRoles, findFirstWithPermission } as never,
      { count, create } as never,
      { hash } as never,
      { get: () => bootstrapAdmin } as never,
    );

  beforeEach(() => {
    jest.clearAllMocks();
    bootstrapAdmin = {
      email: 'admin@example.org',
      password: 'a-long-enough-password',
    };
    count.mockResolvedValue(0);
    findFirstWithPermission.mockResolvedValue({ id: 'role-1', name: 'Chief' });
  });

  it('seeds the default roles on every start-up call', async () => {
    await buildService().onApplicationBootstrap();
    expect(seedDefaultRoles).toHaveBeenCalledTimes(1);
  });

  it('creates the first Admin with the role that can manage users, whatever it is called', async () => {
    await buildService().onApplicationBootstrap();

    expect(findFirstWithPermission).toHaveBeenCalledWith('user.manage');
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'admin@example.org',
        roleId: 'role-1',
        passwordHash: 'hashed-password',
        // the password came from the deployment settings, so it must be replaced at first sign-in
        mustChangePassword: true,
      }),
      null, // made by the system, so the audit log shows no actor
    );
  });

  it('does not create anyone when users already exist', async () => {
    count.mockResolvedValue(3);

    await buildService().onApplicationBootstrap();

    expect(create).not.toHaveBeenCalled();
  });

  it('does not create anyone when no bootstrap credentials are set', async () => {
    bootstrapAdmin = {};

    await buildService().onApplicationBootstrap();

    expect(create).not.toHaveBeenCalled();
  });

  it('refuses a bootstrap password that is too short', async () => {
    bootstrapAdmin = { email: 'admin@example.org', password: 'short' };

    await buildService().onApplicationBootstrap();

    expect(create).not.toHaveBeenCalled();
  });

  it('does not crash or create anyone when no role can manage users', async () => {
    findFirstWithPermission.mockResolvedValue(null);

    await expect(
      buildService().onApplicationBootstrap(),
    ).resolves.toBeUndefined();
    expect(create).not.toHaveBeenCalled();
  });
});
