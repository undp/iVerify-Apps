import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import {
  isPermission,
  lockoutMessage,
  Permission,
  PERMISSIONS,
  PROTECTED_PERMISSIONS,
} from '../common/permissions';
import { Role } from '../database/entities/role.entity';
import { UsersService } from '../users/users.service';
import { RolesService } from './roles.service';

export interface RoleWithUserCount {
  role: Role;
  userCount: number;
}

export interface NewRole {
  name: string;
  description?: string | null;
  permissions: string[];
}

export interface RoleChanges {
  name?: string;
  description?: string | null;
  permissions?: string[];
}

/**
 * The rules for changing roles and their permissions. It sits above both the roles and the users
 * because the rules need to know who holds a role.
 */
@Injectable()
export class RoleManagementService {
  constructor(
    private readonly roles: RolesService,
    private readonly users: UsersService,
  ) {}

  async list(): Promise<RoleWithUserCount[]> {
    const [roles, counts] = await Promise.all([
      this.roles.findAll(),
      this.users.countUsersPerRole(),
    ]);
    return roles.map((role) => ({ role, userCount: counts[role.id] ?? 0 }));
  }

  async create(input: NewRole): Promise<RoleWithUserCount> {
    const name = input.name.trim();
    await this.assertNameIsFree(name);

    const role = await this.roles.create({
      name,
      description: input.description?.trim() || null,
      permissions: this.cleanPermissions(input.permissions),
    });
    return { role, userCount: 0 };
  }

  async update(id: string, changes: RoleChanges): Promise<RoleWithUserCount> {
    const role = await this.roles.getById(id);

    const name = changes.name?.trim();
    if (name !== undefined) await this.assertNameIsFree(name, id);

    const permissions =
      changes.permissions && this.cleanPermissions(changes.permissions);
    if (permissions)
      await this.assertProtectedPermissionsRemain(role, permissions);

    const updated = await this.roles.update(id, {
      name,
      description:
        changes.description === undefined
          ? undefined
          : changes.description?.trim() || null,
      permissions,
    });
    return { role: updated, userCount: await this.userCountOf(id) };
  }

  /** A role that still has users cannot be removed, so nobody is left without permissions. */
  async remove(id: string): Promise<boolean> {
    await this.roles.getById(id);

    const userCount = await this.userCountOf(id);
    if (userCount > 0) {
      throw new ConflictException(
        `This role is assigned to ${userCount} ${userCount === 1 ? 'user' : 'users'}. Move them to another role first`,
      );
    }
    await this.roles.remove(id);
    return true;
  }

  private async userCountOf(roleId: string): Promise<number> {
    return (await this.users.countUsersPerRole())[roleId] ?? 0;
  }

  private async assertNameIsFree(name: string, ownId?: string): Promise<void> {
    const existing = await this.roles.findByName(name);
    if (existing && existing.id !== ownId) {
      throw new ConflictException('A role with this name already exists');
    }
  }

  /** Rejects unknown permissions, drops repeats and keeps the order of the permission list. */
  private cleanPermissions(permissions: string[]): string[] {
    const unknown = permissions.filter(
      (permission) => !isPermission(permission),
    );
    if (unknown.length) {
      throw new BadRequestException(
        `Unknown permission${unknown.length === 1 ? '' : 's'}: ${unknown.join(', ')}`,
      );
    }
    return PERMISSIONS.filter((permission) => permissions.includes(permission));
  }

  /**
   * Lock-out guard: refuses to take user.manage or role.manage away from a role when nobody
   * active would still hold it through another role.
   */
  private async assertProtectedPermissionsRemain(
    role: Role,
    remaining: string[],
  ): Promise<void> {
    for (const permission of Object.keys(
      PROTECTED_PERMISSIONS,
    ) as Permission[]) {
      if (
        !role.permissions.includes(permission) ||
        remaining.includes(permission)
      ) {
        continue;
      }
      const others = await this.users.countActiveWithPermission(permission, {
        roleId: role.id,
      });
      if (others === 0) throw new ConflictException(lockoutMessage(permission));
    }
  }
}
