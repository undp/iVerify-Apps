import { DEFAULT_ROLES } from '../roles/default-roles';
import {
  isPermission,
  lockoutMessage,
  PERMISSION_DESCRIPTIONS,
  PERMISSIONS,
  PROTECTED_PERMISSIONS,
} from './permissions';

describe('permissions', () => {
  it('describes every permission, and only those', () => {
    expect(Object.keys(PERMISSION_DESCRIPTIONS).sort()).toEqual(
      [...PERMISSIONS].sort(),
    );
    for (const description of Object.values(PERMISSION_DESCRIPTIONS)) {
      expect(description.length).toBeGreaterThan(5);
    }
  });

  it('has no repeated permission', () => {
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length);
  });

  it('only protects permissions that exist', () => {
    for (const permission of Object.keys(PROTECTED_PERMISSIONS)) {
      expect(isPermission(permission)).toBe(true);
    }
  });

  it('words the lock-out message after what the permission allows', () => {
    expect(lockoutMessage('user.manage')).toBe(
      'There must always be at least one active user who can manage users',
    );
    expect(lockoutMessage('role.manage')).toBe(
      'There must always be at least one active user who can manage roles',
    );
  });

  describe('default roles', () => {
    it('only use permissions that exist', () => {
      for (const role of DEFAULT_ROLES) {
        for (const permission of role.permissions) {
          expect(isPermission(permission)).toBe(true);
        }
      }
    });

    it('give every protected permission to a starting role, so a new install can manage itself', () => {
      for (const permission of Object.keys(PROTECTED_PERMISSIONS)) {
        expect(
          DEFAULT_ROLES.some((role) =>
            (role.permissions as string[]).includes(permission),
          ),
        ).toBe(true);
      }
    });

    it('give the permission for sensitive stories to the Admin and the three senior roles only', () => {
      const holders = DEFAULT_ROLES.filter((role) =>
        (role.permissions as string[]).includes('story.handle_sensitive'),
      ).map((role) => role.key);
      expect(holders.sort()).toEqual([
        'ADMIN',
        'SENIOR_EDITOR',
        'SENIOR_FACT_CHECKER',
        'SENIOR_SUPERVISOR',
      ]);
    });

    it('make the senior roles the plain roles plus the permission for sensitive stories', () => {
      const permissionsOf = (key: string) =>
        [...(DEFAULT_ROLES.find((role) => role.key === key)?.permissions ?? [])]
          .filter((permission) => permission !== 'story.handle_sensitive')
          .sort();
      expect(permissionsOf('SENIOR_EDITOR')).toEqual(permissionsOf('EDITOR'));
      expect(permissionsOf('SENIOR_FACT_CHECKER')).toEqual(
        permissionsOf('FACT_CHECKER'),
      );
      expect(permissionsOf('SENIOR_SUPERVISOR')).toEqual(
        permissionsOf('SUPERVISOR'),
      );
    });

    it('keep user and role management, unpublishing and configuration to the Admin', () => {
      const admins = [
        'user.manage',
        'role.manage',
        'story.unpublish',
        'config.manage',
      ];
      for (const role of DEFAULT_ROLES.filter((r) => r.name !== 'Admin')) {
        for (const permission of admins) {
          expect(role.permissions as string[]).not.toContain(permission);
        }
      }
    });
  });
});
