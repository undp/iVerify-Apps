import { ConflictException, NotFoundException } from '@nestjs/common';
import { Caller } from '../common/caller';
import { User } from '@iverify/backoffice-db';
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

const by: Caller = {
  user: {
    id: 'admin-1',
    email: 'admin@example.org',
    name: 'Admin',
    roleId: 'admin-role',
    roleName: 'Admin',
    permissions: ['user.manage'],
    mustChangePassword: false,
  },
  ip: '203.0.113.7',
};

describe('UsersService', () => {
  let repository: {
    find: jest.Mock;
    findOne: jest.Mock;
    exists: jest.Mock;
    update: jest.Mock;
    createQueryBuilder: jest.Mock;
    manager: { transaction: jest.Mock };
  };
  let manager: { create: jest.Mock; save: jest.Mock; update: jest.Mock };
  let otherManagers: jest.Mock;
  let roles: { getById: jest.Mock };
  let passwords: { hash: jest.Mock };
  let refreshTokens: { revokeAllForUser: jest.Mock };
  let loginAttempts: { clearForUser: jest.Mock };
  let audit: { record: jest.Mock };
  let service: UsersService;

  /** The audit event written by the one call, and the manager it was written with */
  const recorded = () => ({
    event: audit.record.mock.calls[0][0],
    manager: audit.record.mock.calls[0][1],
  });

  beforeEach(() => {
    otherManagers = jest.fn().mockResolvedValue(1);
    const queryBuilder = {
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getCount: otherManagers,
    };
    manager = {
      create: jest.fn((_entity: unknown, data: unknown) => data),
      save: jest.fn().mockResolvedValue({ id: 'user-1' }),
      update: jest.fn(),
    };
    repository = {
      find: jest.fn(),
      findOne: jest.fn().mockResolvedValue(buildUser()),
      exists: jest.fn().mockResolvedValue(false),
      update: jest.fn(),
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
      manager: {
        transaction: jest.fn((work: (m: typeof manager) => unknown) =>
          work(manager),
        ),
      },
    };
    roles = {
      getById: jest.fn().mockResolvedValue(role(['story.view'], 'role-2')),
    };
    passwords = { hash: jest.fn().mockResolvedValue('hashed') };
    refreshTokens = { revokeAllForUser: jest.fn() };
    loginAttempts = { clearForUser: jest.fn() };
    audit = { record: jest.fn() };
    service = new UsersService(
      repository as never,
      roles as never,
      passwords as never,
      refreshTokens as never,
      loginAttempts as never,
      audit as never,
    );
  });

  describe('createWithTemporaryPassword', () => {
    const input = {
      email: ' New.User@Example.org ',
      name: 'New User',
      roleId: 'role-2',
    };

    it('returns a generated password once and stores only its hash', async () => {
      const { temporaryPassword } = await service.createWithTemporaryPassword(
        input,
        by,
      );

      expect(temporaryPassword).toHaveLength(16);
      expect(passwords.hash).toHaveBeenCalledWith(temporaryPassword);
      const stored = manager.create.mock.calls[0][1];
      expect(stored.passwordHash).toBe('hashed');
      expect(JSON.stringify(stored)).not.toContain(temporaryPassword);
    });

    it('marks the password as temporary so it has to be replaced at the first sign-in', async () => {
      await service.createWithTemporaryPassword(input, by);

      expect(manager.create.mock.calls[0][1]).toMatchObject({
        mustChangePassword: true,
      });
    });

    it('uses the password the admin was shown when one is given', async () => {
      const result = await service.createWithTemporaryPassword(
        { ...input, temporaryPassword: 'kP8#mQ2$vL9!' },
        by,
      );
      expect(result.temporaryPassword).toBe('kP8#mQ2$vL9!');
      expect(passwords.hash).toHaveBeenCalledWith('kP8#mQ2$vL9!');
    });

    it('keeps the email in lower case without spaces', async () => {
      await service.createWithTemporaryPassword(input, by);

      expect(manager.create.mock.calls[0][1].email).toBe(
        'new.user@example.org',
      );
    });

    it('gives each user a different password', async () => {
      const first = await service.createWithTemporaryPassword(input, by);
      const second = await service.createWithTemporaryPassword(input, by);

      expect(first.temporaryPassword).not.toBe(second.temporaryPassword);
    });

    it('refuses an email that is already in use', async () => {
      repository.exists.mockResolvedValue(true);

      await expect(
        service.createWithTemporaryPassword(input, by),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(manager.save).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('refuses a role that does not exist, before creating anything', async () => {
      roles.getById.mockRejectedValue(new NotFoundException());

      await expect(
        service.createWithTemporaryPassword(input, by),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(manager.save).not.toHaveBeenCalled();
      expect(passwords.hash).not.toHaveBeenCalled();
    });

    describe('audit log', () => {
      it('records who created the user, in the same transaction as the user', async () => {
        const { temporaryPassword } = await service.createWithTemporaryPassword(
          input,
          by,
        );

        const { event, manager: usedManager } = recorded();
        expect(event).toMatchObject({
          by,
          action: 'user.created',
          entityType: 'user',
          entityId: 'user-1',
          changes: {
            email: 'new.user@example.org',
            name: 'New User',
            role: 'role-2',
          },
        });
        expect(usedManager).toBe(manager);
        expect(JSON.stringify(event)).not.toContain(temporaryPassword);
        expect(JSON.stringify(event)).not.toContain('hashed');
      });

      it('records a user made by the system, such as the first Admin, without an actor', async () => {
        await service.create(
          { email: 'first@example.org', name: 'First', roleId: 'role-2' },
          null,
        );

        expect(recorded().event).toMatchObject({
          by: null,
          action: 'user.created',
        });
      });
    });
  });

  describe('resetPassword', () => {
    it('sets a new temporary password, flags it and ends all sessions', async () => {
      const { temporaryPassword } = await service.resetPassword('user-1', by);

      expect(passwords.hash).toHaveBeenCalledWith(temporaryPassword);
      expect(manager.update).toHaveBeenCalledWith(
        User,
        { id: 'user-1' },
        {
          passwordHash: 'hashed',
          passwordChangedAt: expect.any(Date),
          mustChangePassword: true,
        },
      );
      expect(refreshTokens.revokeAllForUser).toHaveBeenCalledWith('user-1');
    });

    it('lifts any rate limit block on the user', async () => {
      repository.findOne.mockResolvedValue(
        buildUser({ id: 'user-9', email: 'blocked@example.org' }),
      );

      await service.resetPassword('user-9', by);

      expect(loginAttempts.clearForUser).toHaveBeenCalledWith(
        'blocked@example.org',
        'user-9',
      );
    });

    it('fails for a user who does not exist', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(service.resetPassword('missing', by)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(passwords.hash).not.toHaveBeenCalled();
    });

    it('records the reset in the audit log with the same transaction, and never the password', async () => {
      const { temporaryPassword } = await service.resetPassword('user-1', by);

      const { event, manager: usedManager } = recorded();
      expect(event).toMatchObject({
        by,
        action: 'user.password_reset',
        entityType: 'user',
        entityId: 'user-1',
      });
      expect(usedManager).toBe(manager);
      expect(JSON.stringify(event)).not.toContain(temporaryPassword);
      expect(JSON.stringify(event)).not.toContain('hashed');
    });
  });

  describe('setActive', () => {
    it('deactivating ends the sessions of the user', async () => {
      await service.setActive('user-1', false, by);

      expect(manager.update).toHaveBeenCalledWith(
        User,
        { id: 'user-1' },
        { isActive: false },
      );
      expect(refreshTokens.revokeAllForUser).toHaveBeenCalledWith('user-1');
    });

    it('reactivating does not touch sessions', async () => {
      repository.findOne.mockResolvedValue(buildUser({ isActive: false }));

      await service.setActive('user-1', true, by);

      expect(refreshTokens.revokeAllForUser).not.toHaveBeenCalled();
    });

    it('records deactivation and reactivation under their own actions', async () => {
      await service.setActive('user-1', false, by);
      expect(recorded().event).toMatchObject({
        by,
        action: 'user.deactivated',
        entityType: 'user',
        entityId: 'user-1',
      });
      expect(recorded().manager).toBe(manager);

      audit.record.mockClear();
      repository.findOne.mockResolvedValue(buildUser({ isActive: false }));
      await service.setActive('user-1', true, by);
      expect(recorded().event.action).toBe('user.reactivated');
    });

    it('does nothing, and records nothing, when the user is already in that state', async () => {
      await service.setActive('user-1', true, by);

      expect(manager.update).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
      expect(refreshTokens.revokeAllForUser).not.toHaveBeenCalled();
    });

    describe('lock-out guard', () => {
      const manages = () => buildUser({ role: role(['user.manage']) as never });

      it('refuses to deactivate the last active user who can manage users', async () => {
        repository.findOne.mockResolvedValue(manages());
        otherManagers.mockResolvedValue(0);

        await expect(
          service.setActive('user-1', false, by),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(manager.update).not.toHaveBeenCalled();
        expect(audit.record).not.toHaveBeenCalled();
        expect(refreshTokens.revokeAllForUser).not.toHaveBeenCalled();
      });

      it('allows it when another active user can manage users', async () => {
        repository.findOne.mockResolvedValue(manages());
        otherManagers.mockResolvedValue(1);

        await service.setActive('user-1', false, by);

        expect(manager.update).toHaveBeenCalled();
      });

      it('also protects the last user who can manage roles', async () => {
        repository.findOne.mockResolvedValue(
          buildUser({ role: role(['role.manage']) as never }),
        );
        otherManagers.mockResolvedValue(0);

        await expect(service.setActive('user-1', false, by)).rejects.toThrow(
          'who can manage roles',
        );
        expect(manager.update).not.toHaveBeenCalled();
      });

      it('checks each protected permission the user holds, and names the one that would be lost', async () => {
        repository.findOne.mockResolvedValue(
          buildUser({ role: role(['user.manage', 'role.manage']) as never }),
        );
        // someone else can manage users, nobody else can manage roles
        otherManagers.mockResolvedValueOnce(1).mockResolvedValueOnce(0);

        await expect(service.setActive('user-1', false, by)).rejects.toThrow(
          'who can manage roles',
        );
        expect(otherManagers).toHaveBeenCalledTimes(2);
      });

      it('does not check for a user who cannot manage users', async () => {
        await service.setActive('user-1', false, by);

        expect(repository.createQueryBuilder).not.toHaveBeenCalled();
      });
    });
  });

  describe('the picture', () => {
    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47]),
      Buffer.alloc(20),
    ]);

    it('keeps a picture the person sent and records it', async () => {
      await service.setAvatar('user-1', png, 'image/png', by);
      expect(manager.update).toHaveBeenCalledWith(
        User,
        { id: 'user-1' },
        {
          avatarData: png,
          avatarMimeType: 'image/png',
          avatarUpdatedAt: expect.any(Date),
        },
      );
      expect(recorded().event).toMatchObject({
        action: 'user.avatar_changed',
        entityId: 'user-1',
        changes: { type: 'image/png', size: png.length },
      });
    });

    it('refuses something that is not an image, and keeps nothing', async () => {
      await expect(
        service.setAvatar('user-1', Buffer.from('hello'), 'text/plain', by),
      ).rejects.toThrow(/PNG, JPEG or WebP/);
      expect(manager.update).not.toHaveBeenCalled();
    });

    it('takes the picture away, and does nothing when there is none', async () => {
      await service.removeAvatar('user-1', by);
      expect(manager.update).not.toHaveBeenCalled();

      repository.findOne.mockResolvedValue(
        buildUser({ avatarUpdatedAt: new Date() }),
      );
      await service.removeAvatar('user-1', by);
      expect(manager.update).toHaveBeenCalledWith(
        User,
        { id: 'user-1' },
        { avatarData: null, avatarMimeType: null, avatarUpdatedAt: null },
      );
      expect(recorded().event.action).toBe('user.avatar_removed');
    });

    it('reads the picture for the route that serves it, or says there is none', async () => {
      const qb = repository.createQueryBuilder() as Record<string, jest.Mock>;
      qb.addSelect = jest.fn().mockReturnThis();
      qb.getOne = jest.fn().mockResolvedValue(null);
      await expect(service.getAvatar('user-1')).rejects.toThrow(
        NotFoundException,
      );

      const updatedAt = new Date();
      qb.getOne.mockResolvedValue({
        avatarData: png,
        avatarMimeType: 'image/png',
        avatarUpdatedAt: updatedAt,
      });
      await expect(service.getAvatar('user-1')).resolves.toEqual({
        data: png,
        mimeType: 'image/png',
        updatedAt,
      });
    });
  });

  describe('updateProfile', () => {
    it('changes the name and the language, and records both under the person', async () => {
      await service.updateProfile(
        'user-1',
        { name: 'New Name', language: 'fr' },
        by,
      );
      expect(manager.update).toHaveBeenCalledWith(
        User,
        { id: 'user-1' },
        { name: 'New Name', language: 'fr' },
      );
      expect(recorded().event).toMatchObject({
        by,
        action: 'user.profile_updated',
        entityId: 'user-1',
        changes: { name: ['Someone', 'New Name'], language: [null, 'fr'] },
      });
    });

    it('clears the language when null is sent, and does nothing when nothing changed', async () => {
      repository.findOne.mockResolvedValue(buildUser({ language: 'fr' }));
      await service.updateProfile('user-1', { language: null }, by);
      expect(manager.update).toHaveBeenCalledWith(
        User,
        { id: 'user-1' },
        { language: null },
      );
      manager.update.mockClear();
      audit.record.mockClear();
      await service.updateProfile('user-1', { language: 'fr' }, by);
      expect(manager.update).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('changes the name without touching the role checks', async () => {
      await service.update('user-1', { name: 'New Name' }, by);

      expect(manager.update).toHaveBeenCalledWith(
        User,
        { id: 'user-1' },
        { name: 'New Name' },
      );
      expect(roles.getById).not.toHaveBeenCalled();
    });

    it('refuses an unknown role', async () => {
      roles.getById.mockRejectedValue(new NotFoundException());

      await expect(
        service.update('user-1', { roleId: 'nope' }, by),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(manager.update).not.toHaveBeenCalled();
    });

    describe('audit log', () => {
      it('records the old and new name, in the same transaction', async () => {
        await service.update('user-1', { name: 'New Name' }, by);

        const { event, manager: usedManager } = recorded();
        expect(event).toMatchObject({
          by,
          action: 'user.updated',
          entityType: 'user',
          entityId: 'user-1',
          changes: { name: ['Someone', 'New Name'] },
        });
        expect(usedManager).toBe(manager);
      });

      it('records the role change by role name', async () => {
        await service.update('user-1', { roleId: 'role-2' }, by);

        expect(recorded().event.changes).toEqual({
          role: ['role-1', 'role-2'],
        });
      });

      it('records only what really changed', async () => {
        await service.update(
          'user-1',
          { name: 'Someone', roleId: 'role-2' },
          by,
        );

        expect(recorded().event.changes).toEqual({
          role: ['role-1', 'role-2'],
        });
        expect(manager.update.mock.calls[0][2]).toEqual({ roleId: 'role-2' });
      });

      it('saves and records nothing when nothing changes', async () => {
        const user = await service.update(
          'user-1',
          { name: 'Someone', roleId: 'role-1' },
          by,
        );

        expect(user.id).toBe('user-1');
        expect(manager.update).not.toHaveBeenCalled();
        expect(audit.record).not.toHaveBeenCalled();
      });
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
          service.update('user-1', { roleId: 'role-2' }, by),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(manager.update).not.toHaveBeenCalled();
        expect(audit.record).not.toHaveBeenCalled();
      });

      it('allows it when another active user can manage users', async () => {
        otherManagers.mockResolvedValue(2);

        await service.update('user-1', { roleId: 'role-2' }, by);

        expect(manager.update).toHaveBeenCalledWith(
          User,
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
          service.update('user-1', { roleId: 'role-2' }, by),
        ).rejects.toThrow('who can manage roles');
      });

      it('allows moving to another role that can also manage users', async () => {
        otherManagers.mockResolvedValue(0);
        roles.getById.mockResolvedValue(role(['user.manage'], 'role-2'));

        await service.update('user-1', { roleId: 'role-2' }, by);

        expect(manager.update).toHaveBeenCalled();
      });
    });
  });
});
