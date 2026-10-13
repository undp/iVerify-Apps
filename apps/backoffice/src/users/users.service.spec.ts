import { ConflictException, NotFoundException } from '@nestjs/common';
import { User } from '../database/entities/user.entity';
import { UsersService } from './users.service';

const role = (permissions: string[], id = 'role-1') => ({
  id,
  name: id,
  permissions,
});

const buildUser = (overrides: Partial<User> = {}): User =>
  ({
    id: 'user-1',
    email: 'someone@example.org',
    name: 'Someone',
    roleId: 'role-1',
    role: role(['story.view']),
    isActive: true,
    mustChangePassword: false,
    ...overrides,
  }) as User;

describe('UsersService', () => {
  let repository: {
    find: jest.Mock;
    findOne: jest.Mock;
    exists: jest.Mock;
    save: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    createQueryBuilder: jest.Mock;
  };
  let otherManagers: jest.Mock;
  let roles: { getById: jest.Mock };
  let passwords: { hash: jest.Mock };
  let refreshTokens: { revokeAllForUser: jest.Mock };
  let loginAttempts: { clearForUser: jest.Mock };
  let service: UsersService;

  beforeEach(() => {
    otherManagers = jest.fn().mockResolvedValue(1);
    const queryBuilder = {
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getCount: otherManagers,
    };
    repository = {
      find: jest.fn(),
      findOne: jest.fn().mockResolvedValue(buildUser()),
      exists: jest.fn().mockResolvedValue(false),
      save: jest.fn().mockResolvedValue({ id: 'user-1' }),
      create: jest.fn((data: unknown) => data),
      update: jest.fn(),
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    };
    roles = {
      getById: jest.fn().mockResolvedValue(role(['story.view'], 'role-2')),
    };
    passwords = { hash: jest.fn().mockResolvedValue('hashed') };
    refreshTokens = { revokeAllForUser: jest.fn() };
    loginAttempts = { clearForUser: jest.fn() };
    service = new UsersService(
      repository as never,
      roles as never,
      passwords as never,
      refreshTokens as never,
      loginAttempts as never,
    );
  });

  describe('createWithTemporaryPassword', () => {
    const input = {
      email: ' New.User@Example.org ',
      name: 'New User',
      roleId: 'role-2',
    };

    it('returns a generated password once and stores only its hash', async () => {
      const { temporaryPassword } =
        await service.createWithTemporaryPassword(input);

      expect(temporaryPassword).toHaveLength(16);
      expect(passwords.hash).toHaveBeenCalledWith(temporaryPassword);
      const stored = repository.create.mock.calls[0][0];
      expect(stored.passwordHash).toBe('hashed');
      expect(JSON.stringify(stored)).not.toContain(temporaryPassword);
    });

    it('marks the password as temporary so it has to be replaced at the first sign-in', async () => {
      await service.createWithTemporaryPassword(input);

      expect(repository.create.mock.calls[0][0]).toMatchObject({
        mustChangePassword: true,
      });
    });

    it('keeps the email in lower case without spaces', async () => {
      await service.createWithTemporaryPassword(input);

      expect(repository.create.mock.calls[0][0].email).toBe(
        'new.user@example.org',
      );
    });

    it('gives each user a different password', async () => {
      const first = await service.createWithTemporaryPassword(input);
      const second = await service.createWithTemporaryPassword(input);

      expect(first.temporaryPassword).not.toBe(second.temporaryPassword);
    });

    it('refuses an email that is already in use', async () => {
      repository.exists.mockResolvedValue(true);

      await expect(
        service.createWithTemporaryPassword(input),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('refuses a role that does not exist, before creating anything', async () => {
      roles.getById.mockRejectedValue(new NotFoundException());

      await expect(
        service.createWithTemporaryPassword(input),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.save).not.toHaveBeenCalled();
      expect(passwords.hash).not.toHaveBeenCalled();
    });
  });

  describe('resetPassword', () => {
    it('sets a new temporary password, flags it and ends all sessions', async () => {
      const { temporaryPassword } = await service.resetPassword('user-1');

      expect(passwords.hash).toHaveBeenCalledWith(temporaryPassword);
      expect(repository.update).toHaveBeenCalledWith(
        { id: 'user-1' },
        { passwordHash: 'hashed', mustChangePassword: true },
      );
      expect(refreshTokens.revokeAllForUser).toHaveBeenCalledWith('user-1');
    });

    it('lifts any rate limit block on the user', async () => {
      repository.findOne.mockResolvedValue(
        buildUser({ id: 'user-9', email: 'blocked@example.org' }),
      );

      await service.resetPassword('user-9');

      expect(loginAttempts.clearForUser).toHaveBeenCalledWith(
        'blocked@example.org',
        'user-9',
      );
    });

    it('fails for a user who does not exist', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(service.resetPassword('missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(passwords.hash).not.toHaveBeenCalled();
    });
  });

  describe('setActive', () => {
    it('deactivating ends the sessions of the user', async () => {
      await service.setActive('user-1', false);

      expect(repository.update).toHaveBeenCalledWith(
        { id: 'user-1' },
        { isActive: false },
      );
      expect(refreshTokens.revokeAllForUser).toHaveBeenCalledWith('user-1');
    });

    it('reactivating does not touch sessions', async () => {
      repository.findOne.mockResolvedValue(buildUser({ isActive: false }));

      await service.setActive('user-1', true);

      expect(refreshTokens.revokeAllForUser).not.toHaveBeenCalled();
    });

    describe('lock-out guard', () => {
      const manager = () => buildUser({ role: role(['user.manage']) as never });

      it('refuses to deactivate the last active user who can manage users', async () => {
        repository.findOne.mockResolvedValue(manager());
        otherManagers.mockResolvedValue(0);

        await expect(service.setActive('user-1', false)).rejects.toBeInstanceOf(
          ConflictException,
        );
        expect(repository.update).not.toHaveBeenCalled();
        expect(refreshTokens.revokeAllForUser).not.toHaveBeenCalled();
      });

      it('allows it when another active user can manage users', async () => {
        repository.findOne.mockResolvedValue(manager());
        otherManagers.mockResolvedValue(1);

        await service.setActive('user-1', false);

        expect(repository.update).toHaveBeenCalled();
      });

      it('also protects the last user who can manage roles', async () => {
        repository.findOne.mockResolvedValue(
          buildUser({ role: role(['role.manage']) as never }),
        );
        otherManagers.mockResolvedValue(0);

        await expect(service.setActive('user-1', false)).rejects.toThrow(
          'who can manage roles',
        );
        expect(repository.update).not.toHaveBeenCalled();
      });

      it('checks each protected permission the user holds, and names the one that would be lost', async () => {
        repository.findOne.mockResolvedValue(
          buildUser({ role: role(['user.manage', 'role.manage']) as never }),
        );
        // someone else can manage users, nobody else can manage roles
        otherManagers.mockResolvedValueOnce(1).mockResolvedValueOnce(0);

        await expect(service.setActive('user-1', false)).rejects.toThrow(
          'who can manage roles',
        );
        expect(otherManagers).toHaveBeenCalledTimes(2);
      });

      it('does not check for a user who cannot manage users', async () => {
        await service.setActive('user-1', false);

        expect(repository.createQueryBuilder).not.toHaveBeenCalled();
      });
    });
  });

  describe('update', () => {
    it('changes the name without touching the role checks', async () => {
      await service.update('user-1', { name: 'New Name' });

      expect(repository.update).toHaveBeenCalledWith(
        { id: 'user-1' },
        { name: 'New Name' },
      );
      expect(roles.getById).not.toHaveBeenCalled();
    });

    it('refuses an unknown role', async () => {
      roles.getById.mockRejectedValue(new NotFoundException());

      await expect(
        service.update('user-1', { roleId: 'nope' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.update).not.toHaveBeenCalled();
    });

    describe('lock-out guard', () => {
      beforeEach(() => {
        repository.findOne.mockResolvedValue(
          buildUser({ role: role(['user.manage']) as never }),
        );
        roles.getById.mockResolvedValue(role(['story.view'], 'role-2'));
      });

      it('refuses to move the last user who can manage users to a role that cannot', async () => {
        otherManagers.mockResolvedValue(0);

        await expect(
          service.update('user-1', { roleId: 'role-2' }),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(repository.update).not.toHaveBeenCalled();
      });

      it('allows it when another active user can manage users', async () => {
        otherManagers.mockResolvedValue(2);

        await service.update('user-1', { roleId: 'role-2' });

        expect(repository.update).toHaveBeenCalledWith(
          { id: 'user-1' },
          { roleId: 'role-2' },
        );
      });

      it('lets a user keep user.manage in the new role but refuses losing role.manage', async () => {
        repository.findOne.mockResolvedValue(
          buildUser({ role: role(['user.manage', 'role.manage']) as never }),
        );
        roles.getById.mockResolvedValue(role(['user.manage'], 'role-2'));
        otherManagers.mockResolvedValue(0);

        await expect(
          service.update('user-1', { roleId: 'role-2' }),
        ).rejects.toThrow('who can manage roles');
      });

      it('allows moving to another role that can also manage users', async () => {
        otherManagers.mockResolvedValue(0);
        roles.getById.mockResolvedValue(role(['user.manage'], 'role-2'));

        await service.update('user-1', { roleId: 'role-2' });

        expect(repository.update).toHaveBeenCalled();
      });
    });
  });
});
