import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '../database/entities/role.entity';
import { RoleManagementService } from './role-management.service';

const buildRole = (overrides: Partial<Role> = {}): Role =>
  ({
    id: 'role-1',
    name: 'Reviewer',
    description: null,
    permissions: ['story.view', 'story.review'],
    ...overrides,
  }) as Role;

describe('RoleManagementService', () => {
  let roles: {
    findAll: jest.Mock;
    getById: jest.Mock;
    findByName: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    remove: jest.Mock;
  };
  let users: {
    countUsersPerRole: jest.Mock;
    countActiveWithPermission: jest.Mock;
  };
  let service: RoleManagementService;

  beforeEach(() => {
    roles = {
      findAll: jest.fn(),
      getById: jest.fn().mockResolvedValue(buildRole()),
      findByName: jest.fn().mockResolvedValue(null),
      create: jest.fn((data: object) =>
        Promise.resolve({ id: 'new-role', ...data }),
      ),
      update: jest.fn((id: string, changes: object) =>
        Promise.resolve(buildRole({ id, ...changes })),
      ),
      remove: jest.fn(),
    };
    users = {
      countUsersPerRole: jest.fn().mockResolvedValue({}),
      countActiveWithPermission: jest.fn().mockResolvedValue(1),
    };
    service = new RoleManagementService(roles as never, users as never);
  });

  describe('list', () => {
    it('returns every role with the number of users that have it', async () => {
      roles.findAll.mockResolvedValue([
        buildRole({ id: 'a', name: 'A' }),
        buildRole({ id: 'b', name: 'B' }),
      ]);
      users.countUsersPerRole.mockResolvedValue({ a: 3 });

      const result = await service.list();

      expect(result.map((row) => [row.role.name, row.userCount])).toEqual([
        ['A', 3],
        ['B', 0],
      ]);
    });
  });

  describe('create', () => {
    it('stores the role with its permissions in the order of the permission list, without repeats', async () => {
      await service.create({
        name: '  Fact Reviewer ',
        permissions: ['story.edit', 'intake.view', 'story.edit'],
      });

      expect(roles.create).toHaveBeenCalledWith({
        name: 'Fact Reviewer',
        description: null,
        permissions: ['intake.view', 'story.edit'],
      });
    });

    it('refuses a name that is already taken, ignoring upper and lower case', async () => {
      roles.findByName.mockResolvedValue(buildRole({ name: 'Editor' }));

      await expect(
        service.create({ name: 'editor', permissions: [] }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(roles.create).not.toHaveBeenCalled();
    });

    it('refuses a permission that does not exist and says which one', async () => {
      const error = await service
        .create({ name: 'Odd', permissions: ['story.edit', 'story.fly'] })
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(BadRequestException);
      expect((error as Error).message).toContain('story.fly');
      expect(roles.create).not.toHaveBeenCalled();
    });

    it('can create a role with no permissions at all', async () => {
      await service.create({ name: 'Observer', permissions: [] });
      expect(roles.create).toHaveBeenCalledWith(
        expect.objectContaining({ permissions: [] }),
      );
    });
  });

  describe('update', () => {
    it('replaces the permissions of a role', async () => {
      await service.update('role-1', {
        permissions: ['story.view', 'story.edit'],
      });

      expect(roles.update).toHaveBeenCalledWith(
        'role-1',
        expect.objectContaining({ permissions: ['story.view', 'story.edit'] }),
      );
    });

    it('renames a role', async () => {
      await service.update('role-1', { name: ' Senior Reviewer ' });

      expect(roles.update).toHaveBeenCalledWith(
        'role-1',
        expect.objectContaining({ name: 'Senior Reviewer' }),
      );
    });

    it('lets a role keep its own name while other things change', async () => {
      roles.findByName.mockResolvedValue(buildRole({ id: 'role-1' }));

      await expect(
        service.update('role-1', { name: 'Reviewer' }),
      ).resolves.toBeDefined();
    });

    it('refuses a name another role already has', async () => {
      roles.findByName.mockResolvedValue(
        buildRole({ id: 'other', name: 'Editor' }),
      );

      await expect(
        service.update('role-1', { name: 'Editor' }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(roles.update).not.toHaveBeenCalled();
    });

    it('clears the description when null is sent, and leaves it alone when nothing is sent', async () => {
      await service.update('role-1', { description: null });
      expect(roles.update).toHaveBeenLastCalledWith(
        'role-1',
        expect.objectContaining({ description: null }),
      );

      await service.update('role-1', { name: 'Reviewer' });
      expect(roles.update.mock.calls[1][1].description).toBeUndefined();
    });

    it('refuses an unknown permission', async () => {
      await expect(
        service.update('role-1', { permissions: ['nope.nope'] }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(roles.update).not.toHaveBeenCalled();
    });

    it('fails for a role that does not exist', async () => {
      roles.getById.mockRejectedValue(new NotFoundException());

      await expect(
        service.update('missing', { name: 'X' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    describe('lock-out guard', () => {
      beforeEach(() =>
        roles.getById.mockResolvedValue(
          buildRole({
            id: 'admin-role',
            permissions: ['user.manage', 'role.manage', 'story.view'],
          }),
        ),
      );

      it.each([
        ['user.manage', 'manage users'],
        ['role.manage', 'manage roles'],
      ])(
        'refuses to take %s from the role when nobody else active holds it',
        async (permission, verb) => {
          users.countActiveWithPermission.mockResolvedValue(0);
          const remaining = ['user.manage', 'role.manage', 'story.view'].filter(
            (name) => name !== permission,
          );

          await expect(
            service.update('admin-role', { permissions: remaining }),
          ).rejects.toThrow(`who can ${verb}`);
          expect(roles.update).not.toHaveBeenCalled();
          // the question is asked about everyone outside this role
          expect(users.countActiveWithPermission).toHaveBeenCalledWith(
            permission,
            { roleId: 'admin-role' },
          );
        },
      );

      it('allows it when another active user holds the permission through a different role', async () => {
        users.countActiveWithPermission.mockResolvedValue(1);

        await service.update('admin-role', { permissions: ['story.view'] });

        expect(roles.update).toHaveBeenCalled();
      });

      it('does not check anything when the protected permissions are kept', async () => {
        await service.update('admin-role', {
          permissions: ['user.manage', 'role.manage'],
        });

        expect(users.countActiveWithPermission).not.toHaveBeenCalled();
      });

      it('does not check a role that never had the permission', async () => {
        roles.getById.mockResolvedValue(buildRole());

        await service.update('role-1', { permissions: ['story.view'] });

        expect(users.countActiveWithPermission).not.toHaveBeenCalled();
      });

      it('does not check when only the name changes', async () => {
        await service.update('admin-role', { name: 'Chief' });

        expect(users.countActiveWithPermission).not.toHaveBeenCalled();
      });
    });
  });

  describe('remove', () => {
    it('deletes a role nobody has', async () => {
      expect(await service.remove('role-1')).toBe(true);
      expect(roles.remove).toHaveBeenCalledWith('role-1');
    });

    it('refuses to delete a role that still has users, and says how many', async () => {
      users.countUsersPerRole.mockResolvedValue({ 'role-1': 2 });

      await expect(service.remove('role-1')).rejects.toThrow(
        'assigned to 2 users',
      );
      expect(roles.remove).not.toHaveBeenCalled();
    });

    it('says "user" for a single user', async () => {
      users.countUsersPerRole.mockResolvedValue({ 'role-1': 1 });

      await expect(service.remove('role-1')).rejects.toThrow(
        'assigned to 1 user.',
      );
    });

    it('fails for a role that does not exist', async () => {
      roles.getById.mockRejectedValue(new NotFoundException());

      await expect(service.remove('missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(roles.remove).not.toHaveBeenCalled();
    });
  });
});
