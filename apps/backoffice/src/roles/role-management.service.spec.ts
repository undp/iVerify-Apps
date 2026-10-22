import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Caller } from '../common/caller';
import { Role } from '@iverify/backoffice-db';
import { RoleManagementService } from './role-management.service';

const buildRole = (overrides: Partial<Role> = {}): Role =>
  ({
    id: 'role-1',
    name: 'Reviewer',
    description: null,
    permissions: ['story.view', 'story.review'],
    ...overrides,
  }) as Role;

const by: Caller = {
  user: {
    id: 'admin-1',
    email: 'admin@example.org',
    name: 'Admin',
    roleId: 'admin-role',
    roleName: 'Admin',
    permissions: ['role.manage'],
    mustChangePassword: false,
  },
  ip: '203.0.113.7',
};

describe('RoleManagementService', () => {
  let roles: {
    findAll: jest.Mock;
    getById: jest.Mock;
    findByName: jest.Mock;
    findByKey: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    remove: jest.Mock;
    runInTransaction: jest.Mock;
  };
  let users: {
    countUsersPerRole: jest.Mock;
    countActiveWithPermission: jest.Mock;
  };
  let audit: { record: jest.Mock };
  let translations: {
    resolve: jest.Mock;
    forAdmin: jest.Mock;
    ownTexts: jest.Mock;
    apply: jest.Mock;
    removeAll: jest.Mock;
  };
  let manager: object;
  let service: RoleManagementService;

  /** The audit event written by the one call, and the manager it was written with */
  const recorded = () => ({
    event: audit.record.mock.calls[0][0],
    manager: audit.record.mock.calls[0][1],
  });

  beforeEach(() => {
    manager = { name: 'the transaction' };
    roles = {
      findAll: jest.fn(),
      getById: jest.fn().mockResolvedValue(buildRole()),
      findByName: jest.fn().mockResolvedValue(null),
      findByKey: jest.fn().mockResolvedValue(null),
      create: jest.fn((data: object) =>
        Promise.resolve({ id: 'new-role', ...data }),
      ),
      update: jest.fn((id: string, changes: object) =>
        Promise.resolve(buildRole({ id, ...changes })),
      ),
      remove: jest.fn(),
      runInTransaction: jest.fn((work: (m: object) => unknown) =>
        work(manager),
      ),
    };
    users = {
      countUsersPerRole: jest.fn().mockResolvedValue({}),
      countActiveWithPermission: jest.fn().mockResolvedValue(1),
    };
    audit = { record: jest.fn() };
    translations = {
      resolve: jest.fn().mockResolvedValue(new Map()),
      forAdmin: jest.fn().mockResolvedValue(new Map()),
      ownTexts: jest.fn().mockResolvedValue({}),
      apply: jest.fn().mockResolvedValue(undefined),
      removeAll: jest.fn().mockResolvedValue(undefined),
    };
    service = new RoleManagementService(
      roles as never,
      users as never,
      audit as never,
      translations as never,
    );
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

  describe('languages', () => {
    it('shows the name and description as the language asked for them, and the English ones where it has none', async () => {
      roles.findAll.mockResolvedValue([
        buildRole({
          id: 'a',
          name: 'Supervisor',
          description: 'Admits intakes',
        }),
        buildRole({ id: 'b', name: 'Editor', description: 'Reviews' }),
      ]);
      translations.resolve.mockResolvedValue(
        new Map([
          ['a', { name: 'Superviseur', description: 'Admet les soumissions' }],
          ['b', {}],
        ]),
      );

      const result = await service.list('fr');

      expect(translations.resolve).toHaveBeenCalledWith(
        'role',
        ['a', 'b'],
        'fr',
      );
      expect(result.map((row) => [row.name, row.description])).toEqual([
        ['Superviseur', 'Admet les soumissions'],
        ['Editor', 'Reviews'],
      ]);
    });

    it('gives the admin form every language, with English taken from the role itself', async () => {
      roles.findAll.mockResolvedValue([
        buildRole({
          id: 'a',
          name: 'Supervisor',
          description: 'Admits intakes',
        }),
      ]);
      translations.forAdmin.mockResolvedValue(
        new Map([
          [
            'a',
            [
              {
                languageCode: 'en',
                texts: {},
                inherited: { name: true, description: true },
              },
              {
                languageCode: 'fr',
                texts: { name: 'Superviseur', description: '' },
                inherited: { name: false, description: true },
              },
            ],
          ],
        ]),
      );

      const [row] = await service.list();

      expect(row.translations[0]).toMatchObject({
        languageCode: 'en',
        texts: { name: 'Supervisor', description: 'Admits intakes' },
        inherited: { name: false, description: false },
      });
      expect(row.translations[1].texts.name).toBe('Superviseur');
    });

    it('keeps the English texts and the other languages when a role is created', async () => {
      await service.create(
        {
          key: 'TRANSLATOR',
          name: 'Translator',
          description: 'Translates',
          permissions: [],
          translations: [
            { languageCode: 'fr', name: 'Traducteur' },
            { languageCode: 'EN', name: 'ignored: English is the role itself' },
          ],
        },
        by,
      );

      const [, id, changes, options, usedManager] =
        translations.apply.mock.calls[0];
      expect(id).toBe('new-role');
      expect(changes).toEqual([
        {
          languageCode: 'en',
          fields: { name: 'Translator', description: 'Translates' },
        },
        {
          languageCode: 'fr',
          fields: { name: 'Traducteur', description: undefined },
        },
      ]);
      expect(options.requiredInEnglish).toEqual(['name']);
      expect(usedManager).toBe(manager);
    });

    it('saves only the texts that really changed, and follows a renamed English name', async () => {
      translations.ownTexts.mockResolvedValue({ fr: { name: 'Éditeur' } });

      await service.update(
        'role-1',
        {
          name: 'Chief Editor',
          translations: [
            { languageCode: 'fr', name: 'Éditeur' },
            { languageCode: 'es', name: 'Editor jefe' },
          ],
        },
        by,
      );

      const changes = translations.apply.mock.calls[0][2];
      expect(changes).toEqual([
        { languageCode: 'en', fields: { name: 'Chief Editor' } },
        { languageCode: 'es', fields: { name: 'Editor jefe' } },
      ]);
      expect(audit.record.mock.calls[0][0].changes.texts).toEqual({
        es: { name: [null, 'Editor jefe'] },
      });
    });

    it('records a change of texts alone, without touching the role', async () => {
      await service.update(
        'role-1',
        { translations: [{ languageCode: 'fr', description: 'Relit' }] },
        by,
      );
      expect(roles.update).toHaveBeenCalledWith(
        'role-1',
        { name: undefined, description: undefined, permissions: undefined },
        manager,
      );
      expect(translations.apply).toHaveBeenCalledTimes(1);
    });

    it('removes the texts when the role is deleted', async () => {
      await service.remove('role-1', by);
      expect(translations.removeAll).toHaveBeenCalledWith(
        'role',
        'role-1',
        manager,
      );
    });
  });

  describe('create', () => {
    it('stores the role with its permissions in the order of the permission list, without repeats', async () => {
      await service.create(
        {
          key: 'FACT_REVIEWER',
          name: '  Fact Reviewer ',
          permissions: ['story.edit', 'intake.view', 'story.edit'],
        },
        by,
      );

      expect(roles.create).toHaveBeenCalledWith(
        {
          key: 'FACT_REVIEWER',
          name: 'Fact Reviewer',
          description: null,
          permissions: ['intake.view', 'story.edit'],
        },
        manager,
      );
    });

    it('refuses a name that is already taken, ignoring upper and lower case', async () => {
      roles.findByName.mockResolvedValue(buildRole({ name: 'Editor' }));

      await expect(
        service.create(
          { key: 'EDITOR_2', name: 'editor', permissions: [] },
          by,
        ),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(roles.create).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('refuses a key that another role already has, and creates nothing', async () => {
      roles.findByKey.mockResolvedValue(buildRole({ key: 'EDITOR' }));
      await expect(
        service.create(
          { key: 'EDITOR', name: 'Second editor', permissions: [] },
          by,
        ),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(roles.create).not.toHaveBeenCalled();
    });

    it('refuses a permission that does not exist and says which one', async () => {
      const error = await service
        .create(
          { key: 'ODD', name: 'Odd', permissions: ['story.edit', 'story.fly'] },
          by,
        )
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(BadRequestException);
      expect((error as Error).message).toContain('story.fly');
      expect(roles.create).not.toHaveBeenCalled();
    });

    it('can create a role with no permissions at all', async () => {
      await service.create(
        { key: 'OBSERVER', name: 'Observer', permissions: [] },
        by,
      );
      expect(roles.create).toHaveBeenCalledWith(
        expect.objectContaining({ permissions: [] }),
        manager,
      );
    });

    it('records who created the role and what it holds, in the same transaction', async () => {
      await service.create(
        {
          key: 'REVIEWER',
          name: 'Reviewer',
          description: ' Reads ',
          permissions: ['story.view'],
        },
        by,
      );

      const { event, manager: usedManager } = recorded();
      expect(event).toMatchObject({
        by,
        action: 'role.created',
        entityType: 'role',
        entityId: 'new-role',
        changes: {
          name: 'Reviewer',
          description: 'Reads',
          permissions: ['story.view'],
        },
      });
      expect(usedManager).toBe(manager);
    });
  });

  describe('update', () => {
    it('replaces the permissions of a role', async () => {
      await service.update(
        'role-1',
        { permissions: ['story.view', 'story.edit'] },
        by,
      );

      expect(roles.update).toHaveBeenCalledWith(
        'role-1',
        expect.objectContaining({ permissions: ['story.view', 'story.edit'] }),
        manager,
      );
    });

    it('renames a role', async () => {
      await service.update('role-1', { name: ' Senior Reviewer ' }, by);

      expect(roles.update).toHaveBeenCalledWith(
        'role-1',
        expect.objectContaining({ name: 'Senior Reviewer' }),
        manager,
      );
    });

    it('lets a role keep its own name while other things change', async () => {
      roles.findByName.mockResolvedValue(buildRole({ id: 'role-1' }));

      await expect(
        service.update(
          'role-1',
          { name: 'Reviewer', description: 'Now described' },
          by,
        ),
      ).resolves.toBeDefined();
    });

    it('refuses a name another role already has', async () => {
      roles.findByName.mockResolvedValue(
        buildRole({ id: 'other', name: 'Editor' }),
      );

      await expect(
        service.update('role-1', { name: 'Editor' }, by),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(roles.update).not.toHaveBeenCalled();
    });

    it('clears the description when null is sent, and leaves it alone when nothing is sent', async () => {
      roles.getById.mockResolvedValue(buildRole({ description: 'Old text' }));

      await service.update('role-1', { description: null }, by);
      expect(roles.update).toHaveBeenLastCalledWith(
        'role-1',
        expect.objectContaining({ description: null }),
        manager,
      );

      await service.update('role-1', { name: 'Renamed' }, by);
      expect(roles.update.mock.calls[1][1].description).toBeUndefined();
    });

    it('refuses an unknown permission', async () => {
      await expect(
        service.update('role-1', { permissions: ['nope.nope'] }, by),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(roles.update).not.toHaveBeenCalled();
    });

    it('fails for a role that does not exist', async () => {
      roles.getById.mockRejectedValue(new NotFoundException());

      await expect(
        service.update('missing', { name: 'X' }, by),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    describe('audit log', () => {
      it('records the old and new name', async () => {
        await service.update('role-1', { name: 'Senior Reviewer' }, by);

        const { event, manager: usedManager } = recorded();
        expect(event).toMatchObject({
          by,
          action: 'role.updated',
          entityType: 'role',
          entityId: 'role-1',
          changes: { name: ['Reviewer', 'Senior Reviewer'] },
        });
        expect(usedManager).toBe(manager);
      });

      it('records which permissions were added and which were removed', async () => {
        await service.update(
          'role-1',
          { permissions: ['story.view', 'story.edit'] },
          by,
        );

        expect(recorded().event.changes).toEqual({
          permissions: { added: ['story.edit'], removed: ['story.review'] },
        });
      });

      it('records the old and new description', async () => {
        await service.update('role-1', { description: 'Reads reports' }, by);

        expect(recorded().event.changes).toEqual({
          description: [null, 'Reads reports'],
        });
      });

      it('saves and records nothing when nothing really changes', async () => {
        const result = await service.update(
          'role-1',
          {
            name: 'Reviewer',
            permissions: ['story.review', 'story.view'],
          },
          by,
        );

        expect(result.role.id).toBe('role-1');
        expect(roles.update).not.toHaveBeenCalled();
        expect(audit.record).not.toHaveBeenCalled();
      });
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
            service.update('admin-role', { permissions: remaining }, by),
          ).rejects.toThrow(`who can ${verb}`);
          expect(roles.update).not.toHaveBeenCalled();
          expect(audit.record).not.toHaveBeenCalled();
          // the question is asked about everyone outside this role
          expect(users.countActiveWithPermission).toHaveBeenCalledWith(
            permission,
            { roleId: 'admin-role' },
          );
        },
      );

      it('allows it when another active user holds the permission through a different role', async () => {
        users.countActiveWithPermission.mockResolvedValue(1);

        await service.update('admin-role', { permissions: ['story.view'] }, by);

        expect(roles.update).toHaveBeenCalled();
      });

      it('does not check anything when the protected permissions are kept', async () => {
        await service.update(
          'admin-role',
          { permissions: ['user.manage', 'role.manage'] },
          by,
        );

        expect(users.countActiveWithPermission).not.toHaveBeenCalled();
      });

      it('does not check a role that never had the permission', async () => {
        roles.getById.mockResolvedValue(buildRole());

        await service.update('role-1', { permissions: ['story.view'] }, by);

        expect(users.countActiveWithPermission).not.toHaveBeenCalled();
      });

      it('does not check when only the name changes', async () => {
        await service.update('admin-role', { name: 'Chief' }, by);

        expect(users.countActiveWithPermission).not.toHaveBeenCalled();
      });
    });
  });

  describe('remove', () => {
    it('deletes a role nobody has', async () => {
      expect(await service.remove('role-1', by)).toBe(true);
      expect(roles.remove).toHaveBeenCalledWith('role-1', manager);
    });

    it('refuses to delete a role that still has users, and says how many', async () => {
      users.countUsersPerRole.mockResolvedValue({ 'role-1': 2 });

      await expect(service.remove('role-1', by)).rejects.toThrow(
        'assigned to 2 users',
      );
      expect(roles.remove).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('says "user" for a single user', async () => {
      users.countUsersPerRole.mockResolvedValue({ 'role-1': 1 });

      await expect(service.remove('role-1', by)).rejects.toThrow(
        'assigned to 1 user.',
      );
    });

    it('fails for a role that does not exist', async () => {
      roles.getById.mockRejectedValue(new NotFoundException());

      await expect(service.remove('missing', by)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(roles.remove).not.toHaveBeenCalled();
    });

    it('records the deletion with the name and permissions the role had, in the same transaction', async () => {
      await service.remove('role-1', by);

      const { event, manager: usedManager } = recorded();
      expect(event).toMatchObject({
        by,
        action: 'role.deleted',
        entityType: 'role',
        entityId: 'role-1',
        changes: {
          name: 'Reviewer',
          permissions: ['story.view', 'story.review'],
        },
      });
      expect(usedManager).toBe(manager);
    });
  });
});
