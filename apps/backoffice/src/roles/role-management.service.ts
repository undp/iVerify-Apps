import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { Caller } from '../common/caller';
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
  key: string;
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
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<RoleWithUserCount[]> {
    const [roles, counts] = await Promise.all([
      this.roles.findAll(),
      this.users.countUsersPerRole(),
    ]);
    return roles.map((role) => ({ role, userCount: counts[role.id] ?? 0 }));
  }

  async create(input: NewRole, by: Caller): Promise<RoleWithUserCount> {
    const name = input.name.trim();
    const key = input.key.trim();
    await this.assertNameIsFree(name);
    if (await this.roles.findByKey(key)) {
      throw new ConflictException('A role with this key already exists');
    }

    const data = {
      key,
      name,
      description: input.description?.trim() || null,
      permissions: this.cleanPermissions(input.permissions),
    };
    const role = await this.roles.runInTransaction(async (manager) => {
      const created = await this.roles.create(data, manager);
      await this.audit.record(
        {
          by,
          action: 'role.created',
          entityType: 'role',
          entityId: created.id,
          changes: { ...data },
        },
        manager,
      );
      return created;
    });
    return { role, userCount: 0 };
  }

  async update(
    id: string,
    changes: RoleChanges,
    by: Caller,
  ): Promise<RoleWithUserCount> {
    const role = await this.roles.getById(id);

    const name = changes.name?.trim();
    if (name !== undefined) await this.assertNameIsFree(name, id);

    const description =
      changes.description === undefined
        ? undefined
        : changes.description?.trim() || null;
    const permissions =
      changes.permissions && this.cleanPermissions(changes.permissions);
    if (permissions)
      await this.assertProtectedPermissionsRemain(role, permissions);

    // Only what really changes is saved and recorded
    const changed: Record<string, unknown> = {};
    if (name !== undefined && name !== role.name) {
      changed.name = [role.name, name];
    }
    if (description !== undefined && description !== role.description) {
      changed.description = [role.description, description];
    }
    if (permissions) {
      const added = permissions.filter((p) => !role.permissions.includes(p));
      const removed = role.permissions.filter((p) => !permissions.includes(p));
      if (added.length || removed.length) {
        changed.permissions = { added, removed };
      }
    }
    if (!Object.keys(changed).length) {
      return { role, userCount: await this.userCountOf(id) };
    }

    const updated = await this.roles.runInTransaction(async (manager) => {
      const result = await this.roles.update(
        id,
        {
          name: changed.name ? name : undefined,
          description: changed.description ? description : undefined,
          permissions: changed.permissions ? permissions : undefined,
        },
        manager,
      );
      await this.audit.record(
        {
          by,
          action: 'role.updated',
          entityType: 'role',
          entityId: id,
          changes: changed,
        },
        manager,
      );
      return result;
    });
    return { role: updated, userCount: await this.userCountOf(id) };
  }

  /** A role that still has users cannot be removed, so nobody is left without permissions. */
  async remove(id: string, by: Caller): Promise<boolean> {
    const role = await this.roles.getById(id);

    const userCount = await this.userCountOf(id);
    if (userCount > 0) {
      throw new ConflictException(
        `This role is assigned to ${userCount} ${userCount === 1 ? 'user' : 'users'}. Move them to another role first`,
      );
    }
    await this.roles.runInTransaction(async (manager) => {
      await this.roles.remove(id, manager);
      await this.audit.record(
        {
          by,
          action: 'role.deleted',
          entityType: 'role',
          entityId: id,
          changes: { name: role.name, permissions: role.permissions },
        },
        manager,
      );
    });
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
